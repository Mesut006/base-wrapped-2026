import { YEAR_START, type ActivityTx, type RawActivity } from "./types";

/**
 * Geliştirme için sahte veri (WRAPPED_MOCK=1). Adrese göre deterministik üretir;
 * böylece Blockscout'a erişmeden arayüzü deneyebilirsiniz. Canlıda kullanmayın.
 */
export function mockActivity(address: string): RawActivity {
  let seed = parseInt(address.slice(2, 10), 16) || 1;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const apps = ["0x4200000000000000000000000000000000000006", "0x2626664c2603336e57b271c5c0b26f421741e481", "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad", "0x827922686190790b37229fd06084350e74485b72"];
  const txs: ActivityTx[] = [];
  let n = 0;
  for (let day = 0; day < 334; day++) {
    if (rnd() < 0.55) continue;
    const count = 1 + Math.floor(rnd() * 6);
    for (let k = 0; k < count; k++) {
      const hour = rnd() < 0.2 ? Math.floor(rnd() * 5) : 9 + Math.floor(rnd() * 14);
      txs.push({
        hash: `0x${(++n).toString(16).padStart(64, "0")}`,
        timestamp: YEAR_START + day * 86400 + hour * 3600 + Math.floor(rnd() * 3600),
        to: apps[Math.floor(rnd() ** 2 * apps.length)],
        isContractCall: rnd() > 0.1,
        isDeploy: false,
        success: rnd() > 0.03,
        feeWei: BigInt(Math.floor(2e12 + rnd() * 8e12)),
        valueWei: rnd() < 0.1 ? 10n ** 15n : 0n,
      });
    }
  }
  txs.push({ ...txs[10], hash: "0xdeploy", to: null, isDeploy: true, isContractCall: false });
  const nftTransfers = txs.slice(0, 7).map((t) => ({ hash: t.hash, timestamp: t.timestamp, from: "0x0000000000000000000000000000000000000000", to: address.toLowerCase(), contract: "0xnft", name: "Mock NFT" }));
  const tokenTransfers = Array.from({ length: 12 }, (_, i) => ({ hash: txs[i].hash, timestamp: txs[i].timestamp, from: address.toLowerCase(), to: "0xdex", contract: `0xtoken${i}`, symbol: `T${i}` }));
  return { address: address.toLowerCase(), isSmartWallet: false, txs, tokenTransfers, nftTransfers, truncated: false };
}
