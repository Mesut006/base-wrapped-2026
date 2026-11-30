import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/ogFonts";

export const runtime = "nodejs";
import { badgeById } from "@/lib/badges";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = badgeById(Number(id));
  if (!b) return new Response("not found", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          background: "radial-gradient(circle at 50% 35%, #2b6cff 0%, #0b1b4d 55%, #050816 100%)", color: "white", fontFamily: "Fira Sans",
        }}
      >
        <div style={{ display: "flex", width: 520, height: 520, borderRadius: 999, border: "14px solid rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center", fontSize: 260, background: "rgba(255,255,255,0.08)" }}>
          {b.emoji}
        </div>
        <div style={{ fontSize: 88, fontWeight: 800, marginTop: 56 }}>{b.name.en}</div>
        <div style={{ fontSize: 40, opacity: 0.75, marginTop: 12 }}>Base Wrapped 2026</div>
      </div>
    ),
    { width: 1024, height: 1024, fonts: await ogFonts(), headers: { "cache-control": "public, max-age=86400, immutable" } },
  );
}
