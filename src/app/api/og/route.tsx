import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/ogFonts";
import { getWrapped } from "@/lib/wrapped";
import { badgeById } from "@/lib/badges";
import { parseAddress, parseTz } from "@/lib/http";
import type { Lang } from "@/lib/badges";

export const runtime = "nodejs";

const L = {
  tr: { tx: "işlem", days: "aktif gün", streak: "gün seri", badges: "rozet", sub: "Base'deki yılım", generic: "2026'da Base'de neler yaptın?", cta: "Kendi yılını gör →" },
  en: { tx: "transactions", days: "active days", streak: "day streak", badges: "badges", sub: "My year on Base", generic: "What did you do on Base in 2026?", cta: "See your year →" },
};

const bg = "linear-gradient(135deg, #0052ff 0%, #0b1b4d 60%, #050816 100%)";
const size = { width: 1200, height: 800 };

// Paylaşım kartı (3:2, Farcaster/Base App embed boyutu)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang: Lang = url.searchParams.get("lang") === "en" ? "en" : "tr";
  const t = L[lang];
  const address = parseAddress(url.searchParams.get("address"));

  if (!address) {
    return new ImageResponse(
      (
        <div style={{ ...size, display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: bg, color: "white", fontFamily: "Fira Sans" }}>
          <div style={{ fontSize: 40, opacity: 0.8 }}>BASE WRAPPED</div>
          <div style={{ fontSize: 140, fontWeight: 900, lineHeight: 1 }}>2026</div>
          <div style={{ fontSize: 54, marginTop: 30 }}>{t.generic}</div>
        </div>
      ),
      { ...size, fonts: await ogFonts() },
    );
  }

  const { stats, persona, eligibleBadges } = await getWrapped(address, parseTz(url.searchParams.get("tz")));
  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  const Stat = ({ v, l }: { v: string | number; l: string }) => (
    <div style={{ display: "flex", flexDirection: "column", background: "rgba(255,255,255,0.1)", borderRadius: 28, padding: "24px 32px", width: 240 }}>
      <div style={{ fontSize: 64, fontWeight: 800 }}>{v}</div>
      <div style={{ fontSize: 28, opacity: 0.8 }}>{l}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ ...size, display: "flex", flexDirection: "column", padding: 64, background: bg, color: "white", fontFamily: "Fira Sans" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32, opacity: 0.85 }}>
          <div style={{ display: "flex" }}>BASE WRAPPED 2026 · {t.sub}</div>
          <div style={{ display: "flex" }}>{short}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
          <div style={{ fontSize: 150 }}>{persona.emoji}</div>
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 36 }}>
            <div style={{ fontSize: 96, fontWeight: 900, lineHeight: 1 }}>{persona.title[lang]}</div>
            <div style={{ fontSize: 38, opacity: 0.85, marginTop: 14 }}>{persona.tagline[lang]}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 24, marginTop: 56 }}>
          <Stat v={stats.txCount.toLocaleString("tr-TR")} l={t.tx} />
          <Stat v={stats.activeDays} l={t.days} />
          <Stat v={stats.longestStreak} l={t.streak} />
          <Stat v={eligibleBadges.length} l={t.badges} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
          <div style={{ display: "flex", fontSize: 52 }}>{eligibleBadges.slice(0, 10).map((id) => badgeById(id)?.emoji).join(" ")}</div>
          <div style={{ display: "flex", fontSize: 32, background: "white", color: "#0052ff", padding: "14px 28px", borderRadius: 999, fontWeight: 800 }}>{t.cta}</div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts(), headers: { "cache-control": "public, max-age=1800" } },
  );
}
