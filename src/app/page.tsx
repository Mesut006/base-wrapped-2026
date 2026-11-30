import type { Metadata } from "next";
import WrappedApp from "./WrappedApp";
import { APP_NAME, APP_URL } from "@/lib/config";
import { parseAddress } from "@/lib/http";

type Props = { searchParams: Promise<{ address?: string }> };

/** Paylaşılan linkte (?address=) o cüzdanın kartını embed görseli olarak göster */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const address = parseAddress((await searchParams).address);
  const image = address ? `${APP_URL}/api/og?address=${address}` : `${APP_URL}/api/og`;
  const launchUrl = address ? `${APP_URL}/?address=${address}` : APP_URL;
  const embed = {
    version: "1",
    imageUrl: image,
    button: {
      title: "Open Base Wrapped",
      action: { type: "launch_miniapp", name: APP_NAME, url: launchUrl, splashImageUrl: `${APP_URL}/icon.png`, splashBackgroundColor: "#0052ff" },
    },
  };
  return {
    openGraph: { title: APP_NAME, images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
    other: {
      "fc:miniapp": JSON.stringify(embed),
      "fc:frame": JSON.stringify({ ...embed, button: { ...embed.button, action: { ...embed.button.action, type: "launch_frame" } } }),
      ...(process.env.BASE_APP_ID ? { "base:app_id": process.env.BASE_APP_ID } : {}),
    },
  };
}

export default async function Page({ searchParams }: Props) {
  const address = parseAddress((await searchParams).address) ?? undefined;
  return <WrappedApp initialAddress={address} />;
}
