import { describe, expect, it } from "vitest";
import { computeStats } from "./stats";
import { eligibleBadgeIds, personaFor } from "./badges";
import type { ActivityTx, RawActivity } from "./types";

const ME = "0x00000000000000000000000000000000000000aa";
const ZERO = "0x0000000000000000000000000000000000000000";
const DAY = 86400;
const JAN1 = 1767225600; // 2026-01-01 00:00 UTC

let n = 0;
function tx(ts: number, over: Partial<ActivityTx> = {}): ActivityTx {
  n++;
  return {
    hash: `0x${n.toString(16).padStart(64, "0")}`,
    timestamp: ts,
    to: "0x00000000000000000000000000000000000000c1",
    isContractCall: true,
    isDeploy: false,
    success: true,
    feeWei: 1_000_000_000_000n, // 0.000001 ETH
    valueWei: 0n,
    ...over,
  };
}

function raw(txs: ActivityTx[], extra: Partial<RawActivity> = {}): RawActivity {
  return { address: ME, isSmartWallet: false, txs, tokenTransfers: [], nftTransfers: [], truncated: false, ...extra };
}

describe("computeStats", () => {
  it("boş cüzdan", () => {
    const s = computeStats(raw([]));
    expect(s.txCount).toBe(0);
    expect(s.busiestMonth).toBeNull();
    expect(eligibleBadgeIds(s)).toEqual([]);
    expect(personaFor(s).key).toBe("newcomer");
  });

  it("yıl dışındaki işlemleri ve tekrar eden hash'leri saymaz", () => {
    const a = tx(JAN1 + 10);
    const s = computeStats(raw([tx(JAN1 - 10), a, { ...a }, tx(JAN1 + 365 * DAY + 5)]));
    expect(s.txCount).toBe(1);
  });

  it("başarısız işlemler ücrete dahil, sayıma değil", () => {
    const s = computeStats(raw([tx(JAN1 + 100), tx(JAN1 + 200, { success: false })]));
    expect(s.txCount).toBe(1);
    expect(s.failedTxCount).toBe(1);
    expect(s.feesEth).toBeCloseTo(0.000002);
  });

  it("aktif gün, seri, en yoğun ay ve saat", () => {
    // 3-12 Mart arası her gün (10 gün seri), Mayıs'ta 2 ayrı gün
    const march = JAN1 + 59 * DAY; // 1 Mart
    const txs = [
      ...Array.from({ length: 10 }, (_, i) => tx(march + (i + 2) * DAY + 14 * 3600)),
      tx(march + 70 * DAY + 3600),
      tx(march + 72 * DAY + 3600),
    ];
    const s = computeStats(raw(txs));
    expect(s.activeDays).toBe(12);
    expect(s.longestStreak).toBe(10);
    expect(s.busiestMonth).toBe(2); // Mart
    expect(s.busiestMonthCount).toBe(10);
    expect(s.busiestHour).toBe(14);
    expect(eligibleBadgeIds(s)).toContain(6); // seri rozeti
    expect(eligibleBadgeIds(s)).not.toContain(11); // Ocak'ta işlem yok
  });

  it("saat dilimi ofseti uygulanır", () => {
    const s = computeStats(raw([tx(JAN1 + 22 * 3600)]), 180); // 22:00 UTC = 01:00 İstanbul
    expect(s.busiestHour).toBe(1);
    expect(s.nightOwlRatio).toBe(1);
  });

  it("deploy, benzersiz kontratlar ve top 3", () => {
    const c = (i: number) => `0x${i.toString(16).padStart(40, "0")}`;
    const txs = [
      tx(JAN1 + 1, { to: null, isDeploy: true, isContractCall: false }),
      ...Array.from({ length: 5 }, (_, i) => tx(JAN1 + 10 + i, { to: c(1) })),
      ...Array.from({ length: 3 }, (_, i) => tx(JAN1 + 20 + i, { to: c(2) })),
      tx(JAN1 + 30, { to: c(3) }),
      tx(JAN1 + 31, { to: c(4), isContractCall: false, valueWei: 10n ** 18n }), // düz ETH transferi
    ];
    const s = computeStats(raw(txs));
    expect(s.contractsDeployed).toBe(1);
    expect(s.uniqueContracts).toBe(3);
    expect(s.topContracts.map((t) => t.count)).toEqual([5, 3, 1]);
    expect(s.ethSent).toBe(1);
    expect(personaFor(s).key).toBe("builder");
    expect(eligibleBadgeIds(s)).toEqual(expect.arrayContaining([1, 7, 11]));
  });

  it("NFT mint: sadece kendi başlattığı işlemlerdeki mint'ler (spam airdrop sayılmaz)", () => {
    const mine = tx(JAN1 + 50);
    const nft = (hash: string, from = ZERO) => ({ hash, timestamp: JAN1 + 50, from, to: ME, contract: "0xnft", name: "X" });
    const s = computeStats(
      raw([mine], {
        nftTransfers: [nft(mine.hash), nft("0xspam"), nft(mine.hash, "0x00000000000000000000000000000000000000bb")],
      }),
    );
    expect(s.nftMints).toBe(1);
  });

  it("token sayısı: sadece gönderilen token'lar", () => {
    const tt = (from: string, contract: string) => ({ hash: "0x1", timestamp: JAN1 + 5, from, to: "0xx", contract, symbol: "T" });
    const s = computeStats(raw([], { tokenTransfers: [tt(ME, "0xa"), tt(ME, "0xa"), tt(ME, "0xb"), tt("0xother", "0xc")] }));
    expect(s.tokensTouched).toBe(2);
  });

  it("yoğun kullanıcı: güç kullanıcısı rozetleri ve persona", () => {
    const txs = Array.from({ length: 1200 }, (_, i) => tx(JAN1 + Math.floor(i / 10) * DAY + 12 * 3600 + i));
    const s = computeStats(raw(txs));
    expect(s.activeDays).toBe(120);
    expect(eligibleBadgeIds(s)).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 11]));
    expect(personaFor(s).key).toBe("grinder");
  });
});
