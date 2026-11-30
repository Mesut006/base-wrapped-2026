import { base, baseSepolia } from "viem/chains";
import type { Address } from "viem";

/** Rozet kontratının bulunduğu ağ. Testler için "base-sepolia", canlı için "base". */
export const CHAIN = process.env.NEXT_PUBLIC_CHAIN === "base" ? base : baseSepolia;
export const BADGE_CONTRACT = (process.env.NEXT_PUBLIC_BADGE_CONTRACT || "") as Address | "";
export const APP_URL = (process.env.NEXT_PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
export const APP_NAME = "Base Wrapped 2026";
