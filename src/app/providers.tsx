"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, createConfig, http } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";
import { baseAccount, injected } from "wagmi/connectors";
import { farcasterMiniApp } from "@farcaster/miniapp-wagmi-connector";
import { useState, type ReactNode } from "react";
import { APP_NAME, APP_URL } from "@/lib/config";

const config = createConfig({
  chains: [base, baseSepolia],
  transports: { [base.id]: http(), [baseSepolia.id]: http() },
  connectors: [
    farcasterMiniApp(), // Base App / Farcaster içinde otomatik
    baseAccount({ appName: APP_NAME, appLogoUrl: `${APP_URL}/icon.png` }), // Base Account (eski Coinbase Smart Wallet)
    injected(),
  ],
  ssr: true,
});

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
