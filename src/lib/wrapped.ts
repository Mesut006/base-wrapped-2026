import "server-only";
import { addressInfo, fetchActivity } from "./blockscout";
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

// Basit bellek içi önbellek (sunucu örneği başına). Aynı cüzdan için Blockscout'u tekrar tekrar yormamak için.
const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; value: Promise<WrappedResult> }>();

async function build(address: string, tzOffsetMin: number): Promise<WrappedResult> {
  const mock = process.env.WRAPPED_MOCK === "1";
  const raw = mock ? mockActivity(address) : await fetchActivity(address);
  const stats = computeStats(raw, tzOffsetMin);

  // En çok kullanılan kontratların adlarını getir
  if (!mock) {
    stats.topContracts = await Promise.all(
      stats.topContracts.map(async (c) => ({ ...c, name: (await addressInfo(c.address)).name })),
    );
  } else {
    const names = ["WETH", "Uniswap V3 Router", "Aerodrome", "Zora"];
    stats.topContracts = stats.topContracts.map((c, i) => ({ ...c, name: names[i] ?? null }));
  }

  return { stats, persona: personaFor(stats), eligibleBadges: eligibleBadgeIds(stats), generatedAt: Date.now() };
}

export function getWrapped(address: string, tzOffsetMin = 0): Promise<WrappedResult> {
  const key = `${address.toLowerCase()}:${tzOffsetMin}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = build(address, tzOffsetMin);
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  if (cache.size > 5000) cache.delete(cache.keys().next().value!);
  return value;
}
