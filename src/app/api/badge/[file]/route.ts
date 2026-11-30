import { badgeById } from "@/lib/badges";
import { APP_NAME, APP_URL } from "@/lib/config";

// ERC-1155 metadata: kontratın uri(id) fonksiyonu <BADGE_BASE_URI><id>.json döner
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const id = Number(file.replace(/\.json$/, ""));
  const b = badgeById(id);
  if (!b) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(
    {
      name: `${b.name.en} · ${APP_NAME}`,
      description: `${b.description.en} — ${b.description.tr}`,
      image: `${APP_URL}/api/badge-image/${id}`,
      external_url: APP_URL,
      attributes: [
        { trait_type: "Year", value: "2026" },
        { trait_type: "Badge", value: b.name.en },
        { trait_type: "Soulbound", value: "Yes" },
      ],
    },
    { headers: { "cache-control": "public, max-age=86400" } },
  );
}
