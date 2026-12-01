import { getWrapped } from "@/lib/wrapped";
import { error, json, parseAddress, parseTz } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const address = parseAddress(url.searchParams.get("address"));
  if (!address) return error("Geçersiz adres");
  try {
    const result = await getWrapped(address, parseTz(url.searchParams.get("tz")));
    return json(result, { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    console.error("wrapped failed", address, e);
    return error("Zincir verisi şu an alınamadı, birazdan tekrar deneyin.", 502);
  }
}
