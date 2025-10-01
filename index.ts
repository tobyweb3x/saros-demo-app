import {
  LiquidityBookServices,
  MODE,
  BIN_ARRAY_SIZE,
} from "@saros-finance/dlmm-sdk";
import type {
  GetBinsArrayInfoParams,
  GetBinsReserveParams,
  GetBinsReserveResponse,
} from "@saros-finance/dlmm-sdk";
import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { utils } from "@coral-xyz/anchor";
import { Buffer } from "buffer";
import { BN } from "bn.js";
// import { utility } from "node:util";
import type {
  BinArrayAccount,
  PairAccount,
  PositionAccount,
} from "./idl/types.js";

(async () => {
  try {
    const walletAddr = new PublicKey(
      "EG8dmT2jGBExQ2DFUbG6FiRU7R4cZTqVWAm8oU7Mdsn8"
    );
    const rpcUrl =
      "https://mainnet.helius-rpc.com/?api-key=13af3657-7609-4ede-9305-6ea6c7a2243f";

    const conn = new Connection(rpcUrl);

    const dlmmClient = new LiquidityBookServices({
      mode: MODE.MAINNET,
      options: {
        rpcUrl: rpcUrl,
        commitmentOrConfig: "confirmed",
      },
    });

    const allUserPositions = await getAllUserPositions(
      conn,
      walletAddr,
      dlmmClient
    );

    const position = allUserPositions[0];
    console.log(allUserPositions.length, "\n", position, "\n\n\n");

    // for (const position of allUserPositions) {
    const pairAccount = (await dlmmClient.getPairAccount(
      position?.positionAccount.pair!
    )) as PairAccount;

    // @ts-ignore
    console.log(
      "active_id from pairAccount",
      // @ts-ignore
      pairAccount.activeId,
      // @ts-ignore
      pairAccount.binStep
    );

    // @ts-ignore
    const lowerIndex = Math.floor(position!.positionAccount.lowerBinId / 256);
    // @ts-ignore
    const upperIndex = Math.floor(position!.positionAccount.upperBinId / 256);

    // @ts-ignore
    console.log(
      // @ts-ignore
      position!.positionAccount.lowerBinId,
      // @ts-ignore
      position!.positionAccount.upperBinId,
      lowerIndex,
      upperIndex,
      upperIndex - lowerIndex
    );

    console.log("-------for active_id--------");
    // @ts-ignore
    const binArrayIndex = Math.floor(pairAccount.activeId / BIN_ARRAY_SIZE);
    const firstBinIndex = binArrayIndex * BIN_ARRAY_SIZE;

    const binArray = getBinArrayPda(
      binArrayIndex,
      position?.positionAccount.pair!,
      dlmmClient
    );

    console.log(
      // @ts-ignore
      Math.floor(pairAccount.activeId / BIN_ARRAY_SIZE),
      binArray.toString()
    );

    //@ts-ignore
    const { bins } = await dlmmClient.lbProgram.account.binArray.fetch(
      binArray
    );

    console.log("length of active bin", bins.length);
    for (var i = 0; i < bins.length; i++){
      console.log(bins[i], firstBinIndex + i );
    }

    console.log(
      "-------------------------------------------------------------"
    );

    for (let idx = lowerIndex; idx <= upperIndex; idx++) {
      const binArrayInfo = await getBinArrayInfo(
        {
          binArrayIndex: idx,
          pair: position?.positionAccount.pair!,
          payer: walletAddr,
        },
        dlmmClient
      );

      console.log(
        "resultIndex",
        binArrayInfo.resultIndex,
        idx,
        binArrayInfo.bins.length
      );

      const realBins = binArrayInfo.bins.slice(0, 256);
      for (const b of realBins) {
        console.log(b);
      }
    }

    const rr = await getBinsReserveInformation(
      {
        pair: position?.positionAccount.pair!,
        payer: walletAddr,
        position: position?.positionPda!,
      },
      dlmmClient
    );

    console.log("rr----->", rr);
    console.log("\n\n");

    //   break;
    // }
  } catch (err) {
    console.log(`failed to run app: error: ${err}`);
  }
})();

async function getAllUserPositions(
  conn: Connection,
  walletAddr: PublicKey,
  dlmmClient: LiquidityBookServices
) {
  const tokenAccounts = await conn.getParsedTokenAccountsByOwner(walletAddr, {
    programId: TOKEN_2022_PROGRAM_ID,
  });

  const positionMints = tokenAccounts.value
    .filter((acc) => {
      const amount = acc.account.data.parsed.info.tokenAmount.uiAmount;
      return amount && amount > 0;
    })
    .map((acc) => new PublicKey(acc.account.data.parsed.info.mint));

  const positions = await Promise.all(
    positionMints.map(async (mint) => {
      const [positionPda] = await PublicKey.findProgramAddressSync(
        [Buffer.from(utils.bytes.utf8.encode("position")), mint.toBuffer()],
        dlmmClient.lbProgram.programId
      );
      try {
        const accountInfo = await conn.getAccountInfo(positionPda);
        if (!accountInfo) return null;
        const positionAccount = (await dlmmClient.getPositionAccount(
          positionPda
        )) as PositionAccount;

        if (!positionAccount) return null;
        return {
          positionAccount,
          positionPda: positionPda,
        };
      } catch {
        return null;
      }
    })
  );
  return positions.filter(Boolean);
}

function getBinArrayPda(
  binArrayIndex: number,
  pair: PublicKey,
  dlmmClient: LiquidityBookServices
) {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(utils.bytes.utf8.encode("bin_array")),
      pair.toBuffer(),
      new BN(binArrayIndex).toArrayLike(Buffer, "le", 4),
    ],
    dlmmClient.lbProgram.programId
  )[0];
}

async function getBinArrayInfo(
  params: GetBinsArrayInfoParams,
  dlmmClient: LiquidityBookServices
) {
  const { binArrayIndex, pair, payer } = params;
  let resultIndex = binArrayIndex;
  let result = [];

  const binArray = getBinArrayPda(binArrayIndex, pair, dlmmClient);

  //@ts-ignore
  const { bins } = await dlmmClient.lbProgram.account.binArray.fetch(binArray);
  try {
    const binArrayOther = await dlmmClient.getBinArray({
      binArrayIndex: binArrayIndex + 1,
      pair,
      payer,
    });
    //@ts-ignore
    const res = await dlmmClient.lbProgram.account.binArray.fetch(
      binArrayOther
    );

    result = [...bins, ...res.bins];
  } catch {
    const binArrayOther = await dlmmClient.getBinArray({
      binArrayIndex: binArrayIndex - 1,
      pair,
      payer,
    });
    //@ts-ignore
    const res = await dlmmClient.lbProgram.account.binArray.fetch(
      binArrayOther
    );
    result = [...res.bins, ...bins];
    resultIndex -= 1;
  }

  return { bins: result, resultIndex };
}

async function getBinsReserveInformation(
  params: GetBinsReserveParams,
  dlmmClient: LiquidityBookServices
): Promise<GetBinsReserveResponse[]> {
  const { position, pair, payer } = params;
  const positionInfo = await dlmmClient.getPositionAccount(position);
  const firstBinId = positionInfo.lowerBinId;
  const binArrayIndex = Math.floor(firstBinId / BIN_ARRAY_SIZE);

  const { bins, resultIndex } = await dlmmClient.getBinArrayInfo({
    binArrayIndex,
    pair,
    payer,
  });

  const firstBinIndex = resultIndex * BIN_ARRAY_SIZE;
  const binIds = Array.from(
    { length: positionInfo.upperBinId - firstBinId + 1 },
    (_, i) => firstBinId - firstBinIndex + i
  );

  console.log(
    firstBinId,
    binArrayIndex,
    resultIndex,
    firstBinIndex,
    binIds.length,
    binIds
  );
  const reserveXY = binIds.map((binId: number, index: number) => {
    const liquidityShare = positionInfo.liquidityShares[index].toString();
    const activeBin = bins[binId];

    console.log("---", liquidityShare, activeBin, index, binId);

    if (activeBin) {
      const totalReserveX = +BigInt(activeBin.reserveX).toString();

      const totalReserveY = +BigInt(activeBin.reserveY).toString();

      const totalSupply = +BigInt(activeBin.totalSupply).toString();

      const reserveX =
        Number(totalReserveX) > 0
          ? mulDiv(
              Number(liquidityShare),
              Number(totalReserveX),
              Number(totalSupply),
              "down"
            )
          : 0;

      const reserveY =
        Number(totalReserveY) > 0
          ? mulDiv(
              Number(liquidityShare),
              Number(totalReserveY),
              Number(totalSupply),
              "down"
            )
          : 0;

      return {
        reserveX: reserveX || 0,
        reserveY: reserveY || 0,
        totalSupply: +BigInt(activeBin.totalSupply).toString(),
        binId: firstBinId + index,
        binPosistion: binId,
        liquidityShare: positionInfo.liquidityShares[index],
      };
    }
    return {
      reserveX: 0,
      reserveY: 0,
      totalSupply: "0",
      binId: firstBinId + index,
      binPosistion: binId,
      liquidityShare: liquidityShare,
    };
  });

  return reserveXY;
}

function divRem(numerator: number, denominator: number) {
  if (denominator === 0) {
    throw new Error("Division by zero"); // Xử lý lỗi chia cho 0
  }

  // Tính thương và phần dư
  const quotient = numerator / denominator; // Thương
  const remainder = numerator % denominator; // Phần dư

  return [quotient, remainder]; // Trả về mảng chứa thương và phần dư
}

/// (x * y) / denominator
function mulDiv(
  x: number,
  y: number,
  denominator: number,
  rounding: "up" | "down"
) {
  const prod = x * y;

  if (rounding === "up") {
    return Math.floor((prod + denominator - 1) / denominator);
  }

  if (rounding === "down") {
    const [quotient] = divRem(prod, denominator);
    return quotient;
  }
}
