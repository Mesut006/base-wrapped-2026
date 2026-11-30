import type { Address, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const CLAIM_TYPES = {
  Claim: [
    { name: "to", type: "address" },
    { name: "badgeIds", type: "uint256[]" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export function claimDomain(chainId: number, contract: Address) {
  return { name: "BaseWrapped", version: "1", chainId, verifyingContract: contract } as const;
}

/** Sunucu tarafında, kullanıcının hak ettiği rozetler için EIP-712 claim imzası üretir. */
export async function signClaim(params: {
  privateKey: Hex;
  chainId: number;
  contract: Address;
  to: Address;
  badgeIds: bigint[];
  deadline: bigint;
}): Promise<Hex> {
  const account = privateKeyToAccount(params.privateKey);
  return account.signTypedData({
    domain: claimDomain(params.chainId, params.contract),
    types: CLAIM_TYPES,
    primaryType: "Claim",
    message: { to: params.to, badgeIds: params.badgeIds, deadline: params.deadline },
  });
}
