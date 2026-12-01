import { getWrapped } from "@/lib/wrapped";
import { signClaim } from "@/lib/claimSignature";
import { BADGE_CONTRACT, CHAIN } from "@/lib/config";
import { error, json, parseAddress, parseTz } from "@/lib/http";
import type { Hex } from "viem";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Cüzdanın hak ettiği rozetler için EIP-712 claim imzası döner.
 * Kimlik doğrulama gerekmez: kontrat imzayı msg.sender'a bağladığı için imzayı sadece o cüzdan kullanabilir.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { address?: string; tz?: number };
  const address = parseAddress(body.address);
  if (!address) return error("Geçersiz adres");

  const key = process.env.SIGNER_PRIVATE_KEY as Hex | undefined;
  if (!key || !BADGE_CONTRACT) return error("Claim henüz açılmadı", 503);

  try {
    const { eligibleBadges } = await getWrapped(address, parseTz(body.tz));
    if (!eligibleBadges.length) return error("Bu cüzdan için uygun rozet yok", 404);
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 30 * 60);
    const badgeIds = eligibleBadges.map(BigInt);
    const signature = await signClaim({ privateKey: key, chainId: CHAIN.id, contract: BADGE_CONTRACT, to: address, badgeIds, deadline });
    return json({ badgeIds: eligibleBadges, deadline: deadline.toString(), signature, contract: BADGE_CONTRACT, chainId: CHAIN.id });
  } catch (e) {
    console.error("claim failed", address, e);
    return error("İmza üretilemedi, birazdan tekrar deneyin.", 502);
  }
}
