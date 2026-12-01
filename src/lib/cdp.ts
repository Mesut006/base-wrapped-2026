import "server-only";
import { isAddress } from "viem";
import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { createPrivateKey } from "node:crypto";
import type { ActivityTx, NftTransfer, RawActivity, TokenTransfer } from "./types";
import { YEAR } from "./types";

/**
 * Base zincir verisi: Coinbase CDP SQL API.
 * https://docs.cdp.coinbase.com/data/sql-api
 *
 * Yetkilendirme: CDP Portal → API Keys → Secret API key. İki değer gerekir:
 *   CDP_API_KEY_ID      (anahtar adı / id)
 *   CDP_API_KEY_SECRET  (gizli anahtar)
 * Her istek için kısa ömürlü bir JWT üretilir (uç nokta bunu istiyor; Client API key ile 500 dönüyor).
 * Ayda 1.000 sorgu ücretsiz; bir cüzdan için 2 sorgu atılır ve sonuç önbelleğe alınır.
 */
const ENDPOINT = process.env.CDP_SQL_URL || "https://api.cdp.coinbase.com/platform/v2/data/query/run";
const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, "") || undefined;
const KEY_ID = clean(process.env.CDP_API_KEY_ID);
// Vercel'e yapıştırılan PEM anahtarlarında satır sonları "\n" olarak gelebilir
const KEY_SECRET = normalizeSecret(clean(process.env.CDP_API_KEY_SECRET)?.replace(/\\n/g, "\n"));
const CLIENT_KEY = clean(process.env.CDP_CLIENT_API_KEY);

/** Eski tip "BEGIN EC PRIVATE KEY" anahtarlarını SDK'nın beklediği PKCS#8 biçimine çevirir */
function normalizeSecret(secret?: string) {
  if (!secret || !secret.includes("BEGIN EC PRIVATE KEY")) return secret;
  try {
    return createPrivateKey(secret).export({ type: "pkcs8", format: "pem" }).toString();
  } catch {
    return secret;
  }
}

async function authHeader(): Promise<string> {
  if (KEY_ID && KEY_SECRET) {
    const u = new URL(ENDPOINT);
    const jwt = await generateJwt({
      apiKeyId: KEY_ID,
      apiKeySecret: KEY_SECRET,
      requestMethod: "POST",
      requestHost: u.host,
      requestPath: u.pathname,
      expiresIn: 120,
    });
    return `Bearer ${jwt}`;
  }
  if (CLIENT_KEY) return `Bearer ${CLIENT_KEY}`;
  throw new Error("CDP_API_KEY_ID ve CDP_API_KEY_SECRET tanımlı değil");
}

function keyInfo() {
  if (KEY_ID && KEY_SECRET) return `secret key id: ${KEY_ID.slice(0, 8)}…, secret ${KEY_SECRET.length} karakter`;
  return CLIENT_KEY ? `client key: ${CLIENT_KEY.slice(0, 6)}…, ${CLIENT_KEY.length} karakter` : "anahtar yok";
}
const MAX_ROWS = 50_000;

const YEAR_START_S = Date.UTC(YEAR, 0, 1) / 1000;
const YEAR_END_S = Date.UTC(YEAR + 1, 0, 1) / 1000;

/** Unix saniye → CDP'nin beklediği 'YYYY-MM-DD HH:MM:SS' (UTC) */
const sqlTime = (s: number) => `'${new Date(s * 1000).toISOString().slice(0, 19).replace("T", " ")}'`;

const TRANSFER = "Transfer(address,address,uint256)"; // ERC-20 (3 topic) ve ERC-721 (4 topic)
const TRANSFER_SINGLE = "TransferSingle(address,address,address,uint256,uint256)"; // ERC-1155
const ZERO = "0x0000000000000000000000000000000000000000";

interface SqlResponse<T> {
  result: T[];
  metadata?: { rowCount?: number };
}

export async function runSql<T>(sql: string, label = "query"): Promise<T[]> {
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const started = Date.now();
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: await authHeader(), "content-type": "application/json" },
      body: JSON.stringify({ sql }),
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as SqlResponse<T>;
      console.log(`CDP ${label}: ${json.result?.length ?? 0} satır, ${Date.now() - started} ms`);
      return json.result ?? [];
    }
    const body = (await res.text().catch(() => "")).slice(0, 400);
    last = `CDP ${label} ${res.status} (${Date.now() - started} ms, ${keyInfo()}) ${body}`;
    console.warn(last);
    // Sadece oran sınırı ve geçici ağ geçidi hatalarında tekrar dene; sorgu hatası/zaman aşımı tekrar denenmez
    if (res.status !== 429 && res.status !== 502 && res.status !== 503) break;
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  throw new Error(last || "CDP yanıt vermedi");
}

// ---------------------------------------------------------------------------
// Sorgular (adres önceden isAddress ile doğrulanır ve küçük harfe çevrilir; SQL'e başka girdi girmez)
// ---------------------------------------------------------------------------

// Sütunlar bilinçli olarak az tutuldu (ör. büyük "input" sütunu okunmuyor): CDP sorgu başına okunan veriyi sınırlıyor.
export function activitySql(addr: string, from = YEAR_START_S, to = YEAR_END_S) {
  return `
SELECT 'tx' AS kind, block_number AS bn, transaction_hash AS hash, toUnixTimestamp(timestamp) AS ts, to_address AS target,
       value, '0' AS fee, toUInt8(1) AS ok
FROM base.transactions
WHERE from_address = '${addr}' AND timestamp >= ${sqlTime(from)} AND timestamp < ${sqlTime(to)} AND action = 1
UNION ALL
SELECT 'op' AS kind, block_number AS bn, transaction_hash AS hash, toUnixTimestamp(block_timestamp) AS ts, '' AS target,
       '0' AS value, actual_gas_cost AS fee, toUInt8(success = 'success') AS ok
FROM base.decoded_user_operations
WHERE sender = '${addr}' AND block_timestamp >= ${sqlTime(from)} AND block_timestamp < ${sqlTime(to)} AND action = 1
LIMIT ${MAX_ROWS}`.trim();
}

/**
 * Transferler: sadece cüzdanın işlem yaptığı GÜNLER (zaman indeksi) ve o günlerdeki BLOKLAR taranır.
 * Zaman aralığı vermeden ya da tüm yılı taramak CDP'nin veri sınırını aşıyor.
 */
export function transfersSql(addr: string, blocks: number[], days: string[]) {
  const padded = "0x000000000000000000000000" + addr.slice(2);
  return `
SELECT transaction_hash AS hash, toUnixTimestamp(block_timestamp) AS ts, address AS contract,
       event_signature AS sig, length(topics) AS n, topics[2] AS t2, topics[3] AS t3, topics[4] AS t4
FROM base.events
WHERE toDate(block_timestamp) IN (${days.map((d) => `'${d}'`).join(",")})
  AND block_number IN (${blocks.join(",")})
  AND event_signature IN ('${TRANSFER}', '${TRANSFER_SINGLE}')
  AND has(topics, '${padded}')
  AND action = 'added'
LIMIT ${MAX_ROWS}`.trim();
}

/** Bir transfer sorgusunda en fazla bu kadar gün / blok (sorgu metni 10.000 karakter sınırı ve veri sınırı için) */
export const DAYS_PER_QUERY = 24;
export const BLOCKS_PER_QUERY = 600;

const isTooBig = (e: unknown) => /limit|exceed|scanned more|memory|timed?_?out|timeout| 408 | 504 /i.test(String((e as Error)?.message ?? e));
const MIN_SPAN_S = 14 * 86400;

/**
 * Bir yıllık Base verisi CDP'nin sorgu başına veri sınırını (~93 GiB) aşıyor.
 * Bu yüzden yıl çeyreklere bölünüp paralel sorgulanır; bir parça yine sınıra takılırsa o parça ikiye bölünür.
 */
async function rangedQuery<T>(label: string, build: (from: number, to: number) => string): Promise<T[]> {
  const stats = { queries: 0 };
  const run = async (from: number, to: number): Promise<T[]> => {
    stats.queries++;
    try {
      return await runSql<T>(build(from, to), `${label} ${sqlTime(from)}…`);
    } catch (e) {
      if (!isTooBig(e) || to - from <= MIN_SPAN_S || stats.queries > 40) throw e;
      const mid = Math.floor((from + to) / 2);
      const [l, r] = await Promise.all([run(from, mid), run(mid, to)]);
      return l.concat(r);
    }
  };
  const bounds = [0, 3, 6, 9, 12].map((m) => Date.UTC(YEAR, m, 1) / 1000);
  // Yılın henüz gelmemiş kısmını sorgulama (kota tasarrufu)
  const now = Math.floor(Date.now() / 1000);
  const parts = bounds.slice(0, -1).map((f, i) => [f, bounds[i + 1]] as const).filter(([f]) => f <= now);
  const results = await Promise.all(parts.map(([f, t]) => run(f, t)));
  console.log(`CDP ${label}: ${stats.queries} sorgu`);
  return results.flat();
}

// ---------------------------------------------------------------------------
// Satır → model dönüşümü
// ---------------------------------------------------------------------------

export interface ActivityRow {
  kind: "tx" | "op";
  bn?: number | string;
  hash: string;
  ts: number | string;
  target: string | null;
  value: string | number | null;
  fee: string | number | null;
  ok: number | string;
}

export interface TransferRow {
  hash: string;
  ts: number | string;
  contract: string;
  sig: string;
  n: number | string;
  t2: string | null;
  t3: string | null;
  t4: string | null;
}

const big = (v: string | number | null | undefined) => {
  try {
    return BigInt(String(v ?? "0").split(".")[0] || "0");
  } catch {
    return 0n;
  }
};
const topicAddr = (t: string | null) => (t && t.length >= 42 ? ("0x" + t.slice(-40)).toLowerCase() : ZERO);

export function rowsToActivity(addr: string, rows: ActivityRow[], transfers: TransferRow[], truncated: boolean): RawActivity {
  const txs: ActivityTx[] = rows.map((r) => {
    const target = r.target ? String(r.target).toLowerCase() : "";
    const isOp = r.kind === "op";
    return {
      hash: String(r.hash).toLowerCase(),
      timestamp: Number(r.ts),
      to: target || null,
      // "input" okunmadığı için her hedef adres bir etkileşim sayılır (kontrat ya da kişi).
      // Smart wallet user op'larında hedef bu tablodan görünmüyor.
      isContractCall: !isOp && !!target,
      isDeploy: !isOp && !target,
      success: Number(r.ok) === 1,
      feeWei: big(r.fee),
      valueWei: big(r.value),
    };
  });

  const tokenTransfers: TokenTransfer[] = [];
  const nftTransfers: NftTransfer[] = [];
  const seen = new Set<string>();
  for (const t of transfers) {
    const n = Number(t.n);
    const single = t.sig === TRANSFER_SINGLE;
    const from = single ? topicAddr(t.t3) : topicAddr(t.t2);
    const to = single ? topicAddr(t.t4) : topicAddr(t.t3);
    const key = `${t.hash}:${t.contract}:${from}:${to}:${single ? "" : t.t4}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const base = { hash: String(t.hash).toLowerCase(), timestamp: Number(t.ts), from, to, contract: String(t.contract).toLowerCase() };
    if (single || n === 4) nftTransfers.push({ ...base, name: "NFT" });
    else if (n === 3) tokenTransfers.push({ ...base, symbol: "?" });
  }

  return { address: addr, isSmartWallet: rows.some((r) => r.kind === "op"), txs, tokenTransfers, nftTransfers, truncated };
}

/** Bir cüzdanın 2026 aktivitesini çeker */
export async function fetchActivity(address: string): Promise<RawActivity> {
  if (!isAddress(address)) throw new Error("Geçersiz adres");
  const addr = address.toLowerCase();
  const warnings: string[] = [];
  const activity = await rangedQuery<ActivityRow>("activity", (f, t) => activitySql(addr, f, t));

  // Aktivite gün gün gruplanır: [gün, o günün blokları]
  const byDay = new Map<string, Set<number>>();
  for (const r of activity) {
    const bn = Number(r.bn);
    if (!Number.isFinite(bn) || bn <= 0) continue;
    const day = new Date(Number(r.ts) * 1000).toISOString().slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, new Set());
    byDay.get(day)!.add(bn);
  }
  const days = [...byDay.keys()].sort();
  const groups: string[][] = [];
  let cur: string[] = [];
  let curBlocks = 0;
  for (const d of days) {
    const n = byDay.get(d)!.size;
    if (cur.length && (cur.length >= DAYS_PER_QUERY || curBlocks + n > BLOCKS_PER_QUERY)) {
      groups.push(cur);
      cur = [];
      curBlocks = 0;
    }
    cur.push(d);
    curBlocks += n;
  }
  if (cur.length) groups.push(cur);

  let transferQueries = 0;
  // Bir grup yine sınıra takılırsa günleri ikiye bölüp tekrar dene
  const runGroup = async (g: string[]): Promise<TransferRow[]> => {
    transferQueries++;
    const blocks = g.flatMap((d) => [...byDay.get(d)!]);
    try {
      return await runSql<TransferRow>(transfersSql(addr, blocks, g), `transfers ${g[0]}…${g[g.length - 1]}`);
    } catch (e) {
      if (isTooBig(e) && g.length > 1 && transferQueries < 30) {
        const mid = Math.ceil(g.length / 2);
        const [l, r] = await Promise.all([runGroup(g.slice(0, mid)), runGroup(g.slice(mid))]);
        return l.concat(r);
      }
      const msg = String((e as Error).message).slice(0, 300);
      warnings.push(msg);
      console.warn("transfers query failed", addr, msg);
      return [];
    }
  };
  const transferParts = await Promise.all(groups.map(runGroup));
  const tr = transferParts.flat();
  const raw = rowsToActivity(addr, activity, tr, activity.length >= MAX_ROWS || tr.length >= MAX_ROWS);
  return { ...raw, warnings, queries: { blocks: activity.length, transferQueries } } as RawActivity;
}

// ---------------------------------------------------------------------------
// Bilinen Base kontratları (ad göstermek için). Bilinmeyenler kısaltılmış adresle gösterilir.
// ---------------------------------------------------------------------------

const KNOWN: Record<string, string> = {
  "0x4200000000000000000000000000000000000006": "WETH",
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": "USDC",
  "0x2626664c2603336e57b271c5c0b26f421741e481": "Uniswap",
  "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad": "Uniswap",
  "0x6ff5693b99212da76ad316178a184ab56d299b43": "Uniswap",
  "0xcf77a3ba9a5ca399b7c97c74d54e5b1beb874e43": "Aerodrome",
};

export function knownName(address: string): string | null {
  return KNOWN[address.toLowerCase()] ?? null;
}
