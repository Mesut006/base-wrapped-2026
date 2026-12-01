import { fetchActivity } from "@/lib/cdp";
import { parseAddress } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** GEÇİCİ teşhis sayfası: veri katmanını önbelleksiz çalıştırır ve özetler. Sorun çözülünce silinecek. */
export async function GET(req: Request) {
  const addr = parseAddress(new URL(req.url).searchParams.get("address"));
  if (!addr) return Response.json({ error: "?address=0x... gerekli" }, { status: 400 });
  const t = Date.now();
  try {
    const r = await fetchActivity(addr);
    return Response.json(
      { ok: true, ms: Date.now() - t, txs: r.txs.length, smart: r.isSmartWallet, tokenTransfers: r.tokenTransfers.length, nftTransfers: r.nftTransfers.length, truncated: r.truncated, queries: r.queries, warnings: r.warnings },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return Response.json({ ok: false, ms: Date.now() - t, error: String((e as Error).message).slice(0, 500) }, { headers: { "cache-control": "no-store" } });
  }
}
