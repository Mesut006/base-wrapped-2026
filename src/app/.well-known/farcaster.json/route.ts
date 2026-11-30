import { APP_NAME, APP_URL } from "@/lib/config";

/**
 * Mini app manifesti. accountAssociation değerlerini Base Build ya da Farcaster
 * manifest aracında alan adınızı imzalayarak üretip ortam değişkenlerine koyun.
 */
export function GET() {
  return Response.json({
    accountAssociation: {
      header: process.env.FARCASTER_HEADER || "",
      payload: process.env.FARCASTER_PAYLOAD || "",
      signature: process.env.FARCASTER_SIGNATURE || "",
    },
    miniapp: {
      version: "1",
      name: APP_NAME,
      homeUrl: APP_URL,
      iconUrl: `${APP_URL}/icon.png`,
      splashImageUrl: `${APP_URL}/icon.png`,
      splashBackgroundColor: "#0052ff",
      subtitle: "Your year on Base",
      description: "Connect your wallet to see your 2026 on Base as a story, find your Base persona and claim soulbound badges for what you did.",
      primaryCategory: "social",
      tags: ["base", "wrapped", "2026", "badges", "onchain"],
      heroImageUrl: `${APP_URL}/api/og`,
      tagline: "Your 2026 onchain story",
      ogTitle: APP_NAME,
      ogDescription: "Your 2026 onchain story on Base",
      ogImageUrl: `${APP_URL}/api/og`,
      requiredChains: ["eip155:8453"],
      noindex: false,
    },
  });
}
