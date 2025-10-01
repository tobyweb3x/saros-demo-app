import type { Program, IdlTypes, IdlAccounts } from "@coral-xyz/anchor";
import type { LiquidityBookIDL } from "./liquidity_book.js";

export type liquidityBookProgram = Program<LiquidityBookIDL>;

export type PositionAccount = IdlAccounts<LiquidityBookIDL>["Position"];
export type PairAccount = IdlAccounts<LiquidityBookIDL>["Pair"];

export type BinArrayAccount = IdlAccounts<LiquidityBookIDL>["BinArray"];
