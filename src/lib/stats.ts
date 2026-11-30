import { YEAR, YEAR_END, YEAR_START, type RawActivity, type WrappedStats } from "./types";

const ZERO = "0x0000000000000000000000000000000000000000";
const WEI = 1e18;

/** Unix saniyeyi, verilen UTC ofsetiyle (dakika) yerel tarih bileşenlerine çevirir */
function local(ts: number, tzOffsetMin: number) {
  const d = new Date((ts + tzOffsetMin * 60) * 1000);
  return {
    dayKey: Math.floor((ts + tzOffsetMin * 60) / 86400),
    month: d.getUTCMonth(),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
  };
}

function argmax(arr: number[]): number | null {
  let best = -1;
  let idx: number | null = null;
  arr.forEach((v, i) => {
    if (v > best && v > 0) {
      best = v;
      idx = i;
    }
  });
  return idx;
}

/**
 * Ham aktiviteden 2026 istatistiklerini hesaplar. Saf fonksiyon: ağ erişimi yok.
 * @param tzOffsetMin kullanıcının UTC'ye göre ofseti (dakika), ör. İstanbul için 180
 */
export function computeStats(raw: RawActivity, tzOffsetMin = 0): WrappedStats {
  const me = raw.address.toLowerCase();
  const inYear = (ts: number) => ts >= YEAR_START && ts < YEAR_END;

  // Aynı hash'i bir kez say (smart wallet'ta bir tx birden çok user op içerebilir; onlar farklı hash'lerle gelir)
  const seen = new Set<string>();
  const txs = raw.txs.filter((t) => inYear(t.timestamp) && !seen.has(t.hash) && seen.add(t.hash));
  const ok = txs.filter((t) => t.success);

  const monthly = new Array(12).fill(0);
  const weekdays = new Array(7).fill(0);
  const hours = new Array(24).fill(0);
  const days = new Set<number>();
  const contractCounts = new Map<string, number>();
  let fees = 0n;
  let sent = 0n;
  let deployed = 0;
  let night = 0;

  for (const t of txs) fees += t.feeWei; // başarısız tx de ücret öder

  for (const t of ok) {
    const l = local(t.timestamp, tzOffsetMin);
    monthly[l.month]++;
    weekdays[l.weekday]++;
    hours[l.hour]++;
    days.add(l.dayKey);
    if (l.hour < 5) night++;
    sent += t.valueWei;
    if (t.isDeploy) deployed++;
    if (t.isContractCall && t.to) contractCounts.set(t.to, (contractCounts.get(t.to) ?? 0) + 1);
  }

  // En uzun ardışık gün serisi
  const sortedDays = [...days].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < sortedDays.length; i++) {
    run = i > 0 && sortedDays[i] === sortedDays[i - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }

  const topContracts = [...contractCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([address, count]) => ({ address, name: null, count }));

  // NFT mint: 0x0'dan bana gelen transfer, ve (spam airdrop'ları elemek için) tx'i benim başlattığım işlemlerden biri
  const myHashes = new Set(ok.map((t) => t.hash.toLowerCase()));
  const nftMints = raw.nftTransfers.filter(
    (n) =>
      inYear(n.timestamp) &&
      n.from.toLowerCase() === ZERO &&
      n.to.toLowerCase() === me &&
      myHashes.has(n.hash.toLowerCase()),
  ).length;

  // Dokunulan token: benim gönderdiğim ERC-20'ler (gelen spam token'ları sayma)
  const tokens = new Set(
    raw.tokenTransfers
      .filter((t) => inYear(t.timestamp) && t.from.toLowerCase() === me)
      .map((t) => t.contract.toLowerCase()),
  );

  const timestamps = ok.map((t) => t.timestamp);
  const busiestMonth = argmax(monthly);

  return {
    address: raw.address,
    year: YEAR,
    isSmartWallet: raw.isSmartWallet,
    txCount: ok.length,
    failedTxCount: txs.length - ok.length,
    feesEth: Number(fees) / WEI,
    ethSent: Number(sent) / WEI,
    activeDays: days.size,
    longestStreak: longest,
    busiestMonth,
    busiestMonthCount: busiestMonth === null ? 0 : monthly[busiestMonth],
    busiestWeekday: argmax(weekdays),
    busiestHour: argmax(hours),
    nightOwlRatio: ok.length ? night / ok.length : 0,
    firstTx: timestamps.length ? Math.min(...timestamps) : null,
    lastTx: timestamps.length ? Math.max(...timestamps) : null,
    uniqueContracts: contractCounts.size,
    topContracts,
    contractsDeployed: deployed,
    nftMints,
    tokensTouched: tokens.size,
    monthly,
    truncated: raw.truncated,
  };
}
