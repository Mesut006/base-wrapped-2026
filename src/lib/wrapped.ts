import "server-only";
import { unstable_cache } from "next/cache";
import { fetchActivity, knownName } from "./cdp";
import { computeStats } from "./stats";
import { mockActivity } from "./mock";
import { eligibleBadgeIds, personaFor, type Persona } from "./badges";
import type { WrappedStats } from "./types";

export interface WrappedResult {
  stats: WrappedStats;
  persona: Persona;
  eligibleBadges: number[];
  generatedAt: number;
}

async function build(address: string, tzOffsetMin: number): Promise<WrappedResult> {
  const mock = process.env.WRAPPED_MOCK === "1";
  const raw = mock ? mockActivity(address) : await fetchActivity(address);
  const stats = computeStats(raw, tzOffsetMin);

  if (mock) {
    const names = ["WETH", "Uniswap", "Aerodrome", "Zora"];
    stats.topContracts = stats.topContracts.map((c, i) => ({ ...c, name: names[i] ?? null }));
  } else {
    stats.topContracts = stats.topContracts.map((c) => ({ ...c, name: knownName(c.address) }));
  }

  return { stats, persona: personaFor(stats), eligibleBadges: eligibleBadgeIds(stats), generatedAt: Date.now() };
}

/**
 * Sonuçlar Vercel'in kalıcı önbelleğinde 6 saat tutulur: aynı cüzdan için CDP'ye tekrar sorgu atılmaz
 * (ücretsiz kotayı korur). Aynı sunucu örneğindeki eşzamanlı istekler de tek sorguda birleşir.
 */
const cached = unstable_cache(build, ["wrapped-v3"], { revalidate: 6 * 60 * 60 });
const inflight = new Map<string, Promise<WrappedResult>>();

export function getWrapped(address: string, tzOffsetMin = 0): Promise<WrappedResult> {
  const addr = address.toLowerCase();
  const key = `${addr}:${tzOffsetMin}`;
  const hit = inflight.get(key);
  if (hit) return hit;
  const p = cached(addr, tzOffsetMin).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
