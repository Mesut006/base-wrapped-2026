import "server-only";
import { YEAR_END, YEAR_START, type ActivityTx, type NftTransfer, type RawActivity, type TokenTransfer } from "./types";

/**
 * Base Blockscout API istemcisi.
 * Etherscan Base için ücretsiz API'yi kapattığından Blockscout kullanılıyor.
 *
 * BLOCKSCOUT_API_KEY (proapi_...) verilirse birleşik PRO API kullanılır: https://api.blockscout.com/8453
 * Anahtar dev.blockscout.com'dan ücretsiz alınır. Anahtarsız istekler sunuculardan (Vercel) 403 alabiliyor.
 * BLOCKSCOUT_URL ile adres elle de verilebilir.
 */
const BASE_CHAIN_ID = 8453;
// Kopyala-yapıştırda kalan boşluk ve tırnakları temizle
const API_KEY = process.env.BLOCKSCOUT_API_KEY?.trim().replace(/^["']|["']$/g, "") || undefined;
const BASE_URL = (
  process.env.BLOCKSCOUT_URL || (API_KEY ? `https://api.blockscout.com/${BASE_CHAIN_ID}` : "https://base.blockscout.com")
).replace(/\/$/, "");
const PAGE_SIZE = 1000;
const MAX_RECORDS = 10_000; // Blockscout'un hesap uç noktaları için üst sınırı

async function getJson<T>(url: string): Promise<T> {
  const u = new URL(url);
  if (API_KEY) u.searchParams.set("apikey", API_KEY);
  for (let attempt = 0; attempt < 3; attempt++) {
    const headers: Record<string, string> = { accept: "application/json" };
    if (API_KEY) headers.authorization = `Bearer ${API_KEY}`;
    const res = await fetch(u, { headers, next: { revalidate: 3600 } });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 200);
      throw new Error(`Blockscout ${res.status}: ${u.host}${u.pathname} ${API_KEY ? `(anahtar: ${API_KEY.slice(0, 7)}…, ${API_KEY.length} karakter)` : "(anahtarsız)"} ${body}`);
    }
    return (await res.json()) as T;
  }
  throw new Error(`Blockscout yanıt vermedi: ${u.pathname}`);
}

interface EtherscanResp<T> {
  status: string;
  message: string;
  result: T[] | string | null;
}

/** Etherscan uyumlu `module=account` uç noktasını sayfa sayfa çeker */
async function paged<T>(action: string, params: Record<string, string>): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_RECORDS / PAGE_SIZE; page++) {
    const qs = new URLSearchParams({ module: "account", action, page: String(page), offset: String(PAGE_SIZE), sort: "desc", ...params });
    const r = await getJson<EtherscanResp<T>>(`${BASE_URL}/api?${qs}`);
    const batch = Array.isArray(r.result) ? r.result : [];
    items.push(...batch);
    if (batch.length < PAGE_SIZE) return { items, truncated: false };
  }
  return { items, truncated: true };
}

interface RawTx {
  hash: string;
  timeStamp: string;
  from: string;
  to: string;
  input: string;
  isError: string;
  txreceipt_status?: string;
  gasUsed: string;
  gasPrice: string;
  value: string;
  contractAddress: string;
}

interface RawTokenTx {
  hash: string;
  timeStamp: string;
  from: string;
  to: string;
  contractAddress: string;
  tokenSymbol?: string;
  tokenName?: string;
}

interface AddressInfo {
  is_contract?: boolean;
  name?: string | null;
  implementations?: { name?: string | null }[];
}

/** Adres bir kontrat mı (smart wallet) ve okunabilir adı nedir */
export async function addressInfo(address: string): Promise<{ isContract: boolean; name: string | null }> {
  try {
    const a = await getJson<AddressInfo>(`${BASE_URL}/api/v2/addresses/${address}`);
    return { isContract: !!a.is_contract, name: a.name || a.implementations?.[0]?.name || null };
  } catch {
    return { isContract: false, name: null };
  }
}

const sec = (s: string) => Number(s);

function txFromRaw(t: RawTx): ActivityTx {
  const isDeploy = !t.to && !!t.contractAddress;
  return {
    hash: t.hash.toLowerCase(),
    timestamp: sec(t.timeStamp),
    to: t.to ? t.to.toLowerCase() : null,
    isContractCall: !!t.input && t.input !== "0x",
    isDeploy,
    success: t.isError === "0" && t.txreceipt_status !== "0",
    feeWei: BigInt(t.gasUsed || "0") * BigInt(t.gasPrice || "0"),
    valueWei: BigInt(t.value || "0"),
  };
}

/** Smart wallet (ERC-4337) user operation'ları. Blockscout'un AA indeksleyicisi gerekir; yoksa boş döner. */
interface UserOp {
  hash: string;
  transaction_hash?: string;
  timestamp?: string; // ISO
  status?: boolean;
  fee?: string;
  address?: { hash: string } | string;
  target?: { hash: string } | string;
}

async function fetchUserOps(sender: string): Promise<{ txs: ActivityTx[]; truncated: boolean; ok: boolean }> {
  const txs: ActivityTx[] = [];
  let next: Record<string, string> | null = {};
  try {
    for (let i = 0; i < 40 && next; i++) {
      const qs = new URLSearchParams({ sender, ...next });
      const r: { items?: UserOp[]; next_page_params?: Record<string, string> | null } = await getJson(
        `${BASE_URL}/api/v2/proxy/account-abstraction/operations?${qs}`,
      );
      for (const op of r.items ?? []) {
        if (!op.timestamp) continue;
        const ts = Math.floor(new Date(op.timestamp).getTime() / 1000);
        if (ts < YEAR_START) return { txs, truncated: false, ok: true }; // yeni→eski sıralı
        if (ts >= YEAR_END) continue;
        const target = typeof op.target === "string" ? op.target : op.target?.hash;
        txs.push({
          hash: (op.transaction_hash || op.hash).toLowerCase(),
          timestamp: ts,
          to: target ? target.toLowerCase() : null,
          isContractCall: true,
          isDeploy: false,
          success: op.status !== false,
          feeWei: BigInt(op.fee || "0"),
          valueWei: 0n,
        });
      }
      next = r.next_page_params ?? null;
    }
    return { txs, truncated: !!next, ok: true };
  } catch {
    return { txs, truncated: false, ok: false };
  }
}

/** Bir cüzdanın 2026 aktivitesini çeker */
export async function fetchActivity(address: string): Promise<RawActivity> {
  const addr = address.toLowerCase();
  const range = { start_timestamp: String(YEAR_START), end_timestamp: String(YEAR_END - 1) };

  const [info, txRes, tokenRes, nftRes] = await Promise.all([
    addressInfo(addr),
    paged<RawTx>("txlist", { address: addr, filter_by: "from", ...range }),
    paged<RawTokenTx>("tokentx", { address: addr, ...range }),
    paged<RawTokenTx>("tokennfttx", { address: addr, ...range }),
  ]);

  let txs = txRes.items.filter((t) => t.from?.toLowerCase() === addr).map(txFromRaw);
  let truncated = txRes.truncated || tokenRes.truncated || nftRes.truncated;

  if (info.isContract) {
    const ops = await fetchUserOps(addr);
    txs = txs.concat(ops.txs);
    truncated ||= ops.truncated;
  }

  const tokenTransfers: TokenTransfer[] = tokenRes.items.map((t) => ({
    hash: t.hash.toLowerCase(),
    timestamp: sec(t.timeStamp),
    from: t.from.toLowerCase(),
    to: t.to.toLowerCase(),
    contract: t.contractAddress.toLowerCase(),
    symbol: t.tokenSymbol || "?",
  }));
  const nftTransfers: NftTransfer[] = nftRes.items.map((t) => ({
    hash: t.hash.toLowerCase(),
    timestamp: sec(t.timeStamp),
    from: t.from.toLowerCase(),
    to: t.to.toLowerCase(),
    contract: t.contractAddress.toLowerCase(),
    name: t.tokenName || "NFT",
  }));

  return { address: addr, isSmartWallet: info.isContract, txs, tokenTransfers, nftTransfers, truncated };
}
