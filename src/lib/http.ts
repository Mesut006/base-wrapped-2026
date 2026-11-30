import { isAddress } from "viem";

export function parseAddress(v: string | null | undefined): `0x${string}` | null {
  return v && isAddress(v) ? (v.toLowerCase() as `0x${string}`) : null;
}

/** Saat dilimi ofseti (dakika), -12 ile +14 saat arasına sıkıştırılır */
export function parseTz(v: string | number | null | undefined): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(-720, Math.min(840, n));
}

export function json(data: unknown, init: ResponseInit = {}) {
  return Response.json(data, init);
}

export function error(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
