import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/ogFonts";
import { getWrapped } from "@/lib/wrapped";
import { badgeById } from "@/lib/badges";
import { parseAddress, parseTz } from "@/lib/http";
import { MONTHS } from "@/lib/i18n";
import type { Lang } from "@/lib/badges";

export const runtime = "nodejs";
export const maxDuration = 120;

const C = { blue: "#0000ff", deep: "#0000b8", ink: "#070a24", paper: "#f3f5ff", signal: "#ffd400" };
const size = { width: 1200, height: 800 };

const L = {
  tr: { tx: "işlem", days: "aktif gün", streak: "gün seri", badges: "rozet", generic: "Base'deki yılın, blok blok.", cta: "Kendi yılını gör", busiest: "En yoğun ay" },
  en: { tx: "transactions", days: "active days", streak: "day streak", badges: "badges", generic: "Your year on Base, block by block.", cta: "See your year", busiest: "Busiest month" },
};

const HERO = [38, 52, 30, 64, 46, 72, 58, 88, 66, 94, 78, 100];

// Paylaşım kartı (3:2, Farcaster/Base App embed boyutu). Sitedeki kimliğin aynısı: mavi zemin, ay blokları.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang: Lang = url.searchParams.get("lang") === "en" ? "en" : "tr";
  const t = L[lang];
  const address = parseAddress(url.searchParams.get("address"));
  const fonts = await ogFonts();

  const Blocks = ({ values, hot, height, base = C.deep }: { values: number[]; hot: number | null; height: number; base?: string }) => {
    const max = Math.max(...values, 1);
    return (
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height, width: "100%" }}>
        {values.map((v, i) => (
          <div
            key={i}
            style={{
              display: "flex", flex: 1, borderRadius: "10px 10px 0 0",
              height: Math.max(10, (v / max) * height),
              background: i === hot ? C.signal : base,
            }}
          />
        ))}
      </div>
    );
  };

  if (!address) {
    return new ImageResponse(
      (
        <div style={{ ...size, display: "flex", flexDirection: "column", background: C.blue, color: C.paper, fontFamily: "Manrope" }}>
          <div style={{ display: "flex", flexDirection: "column", padding: "64px 72px 0" }}>
            <div style={{ display: "flex", fontFamily: "Unbounded", fontWeight: 900, fontSize: 220, lineHeight: 0.85, letterSpacing: -10 }}>2026</div>
            <div style={{ display: "flex", fontFamily: "Unbounded", fontWeight: 700, fontSize: 52, marginTop: 28 }}>{t.generic}</div>
          </div>
          <div style={{ display: "flex", marginTop: "auto", padding: "0 72px" }}>
            <div style={{ display: "flex", width: "100%" }}><Blocks values={HERO} hot={9} height={260} /></div>
          </div>
        </div>
      ),
      { ...size, fonts },
    );
  }

  const { stats, persona: p, eligibleBadges } = await getWrapped(address, parseTz(url.searchParams.get("tz")));
  // Emoji'ler çalışma anında CDN'den yüklenir; ağ erişimi olmayan geliştirme ortamında OG_NO_EMOJI=1 ile kapatılabilir
  const noEmoji = process.env.OG_NO_EMOJI === "1";
  const persona = noEmoji ? { ...p, emoji: "" } : p;
  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  const fmt = (n: number) => n.toLocaleString(lang === "tr" ? "tr-TR" : "en-US");

  const Stat = ({ v, l }: { v: string | number; l: string }) => (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontFamily: "Unbounded", fontWeight: 900, fontSize: 68, lineHeight: 1 }}>{v}</div>
      <div style={{ display: "flex", fontSize: 26, fontWeight: 700, opacity: 0.75, marginTop: 6 }}>{l}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ ...size, display: "flex", background: C.blue, color: C.paper, fontFamily: "Manrope" }}>
        {/* Sol: kişilik ve rakamlar */}
        <div style={{ display: "flex", flexDirection: "column", width: 700, padding: "56px 0 56px 64px" }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, opacity: 0.75 }}>Base Wrapped 2026 · {short}</div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
            <div style={{ display: "flex", fontSize: 110 }}>{persona.emoji}</div>
            <div style={{ display: "flex", fontFamily: "Unbounded", fontWeight: 900, fontSize: 72, lineHeight: 1, marginLeft: 24, letterSpacing: -2 }}>
              {persona.title[lang]}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 700, marginTop: 16, opacity: 0.9 }}>{persona.tagline[lang]}</div>
          <div style={{ display: "flex", gap: 56, marginTop: "auto" }}>
            <Stat v={fmt(stats.txCount)} l={t.tx} />
            <Stat v={stats.activeDays} l={t.days} />
            <Stat v={stats.longestStreak} l={t.streak} />
          </div>
        </div>

        {/* Sağ: yılın blokları ve rozetler */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.ink, padding: "56px 48px" }}>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, opacity: 0.7 }}>{t.busiest}</div>
          <div style={{ display: "flex", fontFamily: "Unbounded", fontWeight: 900, fontSize: 48, marginTop: 6, color: C.signal }}>
            {stats.busiestMonth !== null ? MONTHS[lang][stats.busiestMonth] : "—"}
          </div>
          <div style={{ display: "flex", marginTop: 28 }}>
            <div style={{ display: "flex", width: "100%" }}><Blocks values={stats.monthly} hot={stats.busiestMonth} height={250} base="rgba(243,245,255,0.28)" /></div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: "auto", fontSize: 40 }}>
            {eligibleBadges.slice(0, 7).map((id) => (
              noEmoji ? (
              <div key={id} style={{ display: "flex", width: 44, height: 44, borderRadius: 10, background: C.blue }} />
            ) : (
              <div key={id} style={{ display: "flex" }}>{badgeById(id)?.emoji}</div>
            )
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, marginTop: 14 }}>
            {eligibleBadges.length} {t.badges} · {t.cta}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts, headers: { "cache-control": "public, max-age=1800" } },
  );
}
