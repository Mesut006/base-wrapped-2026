import { activitySql, runSql, transfersSql } from "@/lib/cdp";
import { parseAddress } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GEÇİCİ teşhis sayfası: CDP SQL sorgusunu parça parça dener, hangi parçanın hata verdiğini gösterir.
 * Sorun çözülünce silinecek. Kullanım: /api/cdp-check?address=0x...
 */
export async function GET(req: Request) {
  const addr = parseAddress(new URL(req.url).searchParams.get("address"));
  if (!addr) return Response.json({ error: "?address=0x... gerekli" }, { status: 400 });
  const pad = "0x000000000000000000000000" + addr.slice(2);

  const steps: [string, string][] = [
    ["1-basit", "SELECT 1 AS x"],
    ["2-tx-son-ay", `SELECT transaction_hash, timestamp, to_address, value FROM base.transactions WHERE from_address = '${addr}' AND timestamp >= '2026-11-01 00:00:00' LIMIT 3`],
    ["3-tx-unix", `SELECT transaction_hash, toUnixTimestamp(timestamp) AS ts FROM base.transactions WHERE from_address = '${addr}' AND timestamp >= '2026-11-01 00:00:00' LIMIT 3`],
    ["4-tx-length-input", `SELECT transaction_hash, length(input) AS n FROM base.transactions WHERE from_address = '${addr}' AND timestamp >= '2026-11-01 00:00:00' LIMIT 3`],
    ["5-tx-action", `SELECT transaction_hash FROM base.transactions WHERE from_address = '${addr}' AND timestamp >= '2026-11-01 00:00:00' AND action = 1 LIMIT 3`],
    ["6-tx-yil", `SELECT transaction_hash, timestamp FROM base.transactions WHERE from_address = '${addr}' AND timestamp >= '2026-01-01 00:00:00' AND timestamp < '2027-01-01 00:00:00' LIMIT 3`],
    ["7-userop", `SELECT transaction_hash, block_timestamp, actual_gas_cost, success FROM base.decoded_user_operations WHERE sender = '${addr}' AND block_timestamp >= '2026-01-01 00:00:00' LIMIT 3`],
    ["8-events-from", `SELECT transaction_hash, address, topics FROM base.events WHERE event_signature = 'Transfer(address,address,uint256)' AND transaction_from = '${addr}' AND block_timestamp >= '2026-11-01 00:00:00' LIMIT 3`],
    ["9-events-has", `SELECT transaction_hash FROM base.events WHERE event_signature = 'Transfer(address,address,uint256)' AND has(topics, '${pad}') AND block_timestamp >= '2026-11-01 00:00:00' LIMIT 3`],
    ["10-tam-activity", activitySql(addr)],
    ["11-tam-transfers", transfersSql(addr)],
  ];

  const out = [];
  for (const [name, sql] of steps) {
    const t = Date.now();
    try {
      const rows = await runSql<Record<string, unknown>>(sql, name);
      out.push({ adim: name, ok: true, ms: Date.now() - t, satir: rows.length, ornek: rows[0] ?? null });
    } catch (e) {
      out.push({ adim: name, ok: false, ms: Date.now() - t, hata: String((e as Error).message).slice(0, 300) });
    }
  }
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
