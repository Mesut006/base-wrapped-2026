import type { WrappedStats } from "./types";

export type Lang = "tr" | "en";
type T = Record<Lang, string>;

export interface BadgeDef {
  /** Kontrattaki ERC-1155 token id'si. Değiştirmeyin; deploy sonrası sabittir. */
  id: number;
  emoji: string;
  name: T;
  description: T;
  /** Uygunluk koşulu */
  eligible: (s: WrappedStats) => boolean;
  /** İlerleme göstergesi için mevcut değer / hedef (opsiyonel) */
  progress?: (s: WrappedStats) => [number, number];
}

export const BADGES: BadgeDef[] = [
  {
    id: 1,
    emoji: "🔵",
    name: { tr: "Base Vatandaşı", en: "Base Citizen" },
    description: { tr: "2026'da Base'de en az bir işlem yaptın", en: "Made at least one transaction on Base in 2026" },
    eligible: (s) => s.txCount >= 1,
    progress: (s) => [s.txCount, 1],
  },
  {
    id: 2,
    emoji: "📅",
    name: { tr: "Müdavim", en: "Regular" },
    description: { tr: "30 farklı günde aktiftin", en: "Active on 30 different days" },
    eligible: (s) => s.activeDays >= 30,
    progress: (s) => [s.activeDays, 30],
  },
  {
    id: 3,
    emoji: "🏛️",
    name: { tr: "Sadık", en: "Devoted" },
    description: { tr: "100 farklı günde aktiftin", en: "Active on 100 different days" },
    eligible: (s) => s.activeDays >= 100,
    progress: (s) => [s.activeDays, 100],
  },
  {
    id: 4,
    emoji: "💯",
    name: { tr: "Yüzbaşı", en: "Centurion" },
    description: { tr: "100+ başarılı işlem", en: "100+ successful transactions" },
    eligible: (s) => s.txCount >= 100,
    progress: (s) => [s.txCount, 100],
  },
  {
    id: 5,
    emoji: "⚡",
    name: { tr: "Güç Kullanıcısı", en: "Power User" },
    description: { tr: "1.000+ başarılı işlem", en: "1,000+ successful transactions" },
    eligible: (s) => s.txCount >= 1000,
    progress: (s) => [s.txCount, 1000],
  },
  {
    id: 6,
    emoji: "🔥",
    name: { tr: "Seri", en: "On Fire" },
    description: { tr: "7 gün üst üste işlem yaptın", en: "Transacted 7 days in a row" },
    eligible: (s) => s.longestStreak >= 7,
    progress: (s) => [s.longestStreak, 7],
  },
  {
    id: 7,
    emoji: "🛠️",
    name: { tr: "Builder", en: "Builder" },
    description: { tr: "Base'e en az bir kontrat deploy ettin", en: "Deployed at least one contract to Base" },
    eligible: (s) => s.contractsDeployed >= 1,
    progress: (s) => [s.contractsDeployed, 1],
  },
  {
    id: 8,
    emoji: "🖼️",
    name: { tr: "Koleksiyoncu", en: "Collector" },
    description: { tr: "5+ NFT mint ettin", en: "Minted 5+ NFTs" },
    eligible: (s) => s.nftMints >= 5,
    progress: (s) => [s.nftMints, 5],
  },
  {
    id: 9,
    emoji: "🧭",
    name: { tr: "Kaşif", en: "Explorer" },
    description: { tr: "25+ farklı kontratla etkileşime girdin", en: "Interacted with 25+ different contracts" },
    eligible: (s) => s.uniqueContracts >= 25,
    progress: (s) => [s.uniqueContracts, 25],
  },
  {
    id: 10,
    emoji: "🪙",
    name: { tr: "Token Avcısı", en: "Token Hopper" },
    description: { tr: "10+ farklı token gönderdin", en: "Sent 10+ different tokens" },
    eligible: (s) => s.tokensTouched >= 10,
    progress: (s) => [s.tokensTouched, 10],
  },
  {
    id: 11,
    emoji: "🌅",
    name: { tr: "Erkenci", en: "Early Bird" },
    description: { tr: "Yılın ilk işlemini Ocak'ta yaptın", en: "Made your first 2026 transaction in January" },
    eligible: (s) => s.firstTx !== null && new Date(s.firstTx * 1000).getUTCMonth() === 0,
  },
  {
    id: 12,
    emoji: "🦉",
    name: { tr: "Gece Kuşu", en: "Night Owl" },
    description: {
      tr: "İşlemlerinin %25'inden fazlası gece 00:00–05:00 arasında (en az 20 işlem)",
      en: "Over 25% of your transactions between 00:00–05:00 (min. 20 txs)",
    },
    eligible: (s) => s.txCount >= 20 && s.nightOwlRatio > 0.25,
  },
];

export const MAX_BADGE_ID = Math.max(...BADGES.map((b) => b.id));

export function eligibleBadgeIds(s: WrappedStats): number[] {
  return BADGES.filter((b) => b.eligible(s)).map((b) => b.id);
}

export function badgeById(id: number) {
  return BADGES.find((b) => b.id === id);
}

// -------------------------------------------------------------------------
// Persona ("Base kişiliği")
// -------------------------------------------------------------------------

export interface Persona {
  key: string;
  emoji: string;
  title: T;
  tagline: T;
}

const PERSONAS: (Persona & { match: (s: WrappedStats) => boolean })[] = [
  {
    key: "builder",
    emoji: "🛠️",
    title: { tr: "Builder", en: "The Builder" },
    tagline: { tr: "Sen sadece kullanmadın, inşa ettin.", en: "You didn't just use Base, you built on it." },
    match: (s) => s.contractsDeployed >= 1,
  },
  {
    key: "grinder",
    emoji: "⚙️",
    title: { tr: "Makine", en: "The Grinder" },
    tagline: { tr: "Zincir senin ikinci evin.", en: "The chain is your second home." },
    match: (s) => s.txCount >= 500 && s.activeDays >= 60,
  },
  {
    key: "collector",
    emoji: "🖼️",
    title: { tr: "Koleksiyoncu", en: "The Collector" },
    tagline: { tr: "Cüzdanın bir galeri.", en: "Your wallet is a gallery." },
    match: (s) => s.nftMints >= 10,
  },
  {
    key: "trader",
    emoji: "📈",
    title: { tr: "Trader", en: "The Trader" },
    tagline: { tr: "Token'lar arasında sörf yaptın.", en: "You surfed between tokens all year." },
    match: (s) => s.tokensTouched >= 10,
  },
  {
    key: "explorer",
    emoji: "🧭",
    title: { tr: "Kaşif", en: "The Explorer" },
    tagline: { tr: "Her yeni uygulamayı ilk sen denedin.", en: "First to try every new app." },
    match: (s) => s.uniqueContracts >= 25,
  },
  {
    key: "nightowl",
    emoji: "🦉",
    title: { tr: "Gece Kuşu", en: "The Night Owl" },
    tagline: { tr: "Zincir uyumaz, sen de uyumadın.", en: "The chain never sleeps, and neither do you." },
    match: (s) => s.txCount >= 20 && s.nightOwlRatio > 0.25,
  },
  {
    key: "steady",
    emoji: "🐢",
    title: { tr: "İstikrarlı", en: "The Steady One" },
    tagline: { tr: "Yavaş ama emin adımlarla.", en: "Slow and steady." },
    match: (s) => s.activeDays >= 30,
  },
  {
    key: "visitor",
    emoji: "👋",
    title: { tr: "Misafir", en: "The Visitor" },
    tagline: { tr: "Base'e uğradın, 2027'de daha fazlası seni bekliyor.", en: "You stopped by. 2027 has more in store." },
    match: (s) => s.txCount >= 1,
  },
  {
    key: "newcomer",
    emoji: "🌱",
    title: { tr: "Yeni Gelen", en: "The Newcomer" },
    tagline: { tr: "Hikayen daha yeni başlıyor.", en: "Your story is just beginning." },
    match: () => true,
  },
];

export function personaFor(s: WrappedStats): Persona {
  const p = PERSONAS.find((x) => x.match(s))!;
  return { key: p.key, emoji: p.emoji, title: p.title, tagline: p.tagline };
}
