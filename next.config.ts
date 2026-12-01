import type { NextConfig } from "next";

// @base-org/account, kullanmadığımız ödeme (x402) özellikleri için,
// wagmi ise kullanmadığımız connector'lar için opsiyonel paketleri import ediyor.
// Bunları boş modüle yönlendiriyoruz ki derleme bozulmasın.
const optionalStubs = [
  "@x402/core/client",
  "@x402/evm",
  "@x402/evm/exact/client",
  "@x402/evm/upto/client",
  "@x402/svm/exact/client",
  // wagmi'nin kullanmadığımız connector'larının opsiyonel bağımlılıkları
  "@coinbase/wallet-sdk",
  "@metamask/connect-evm",
  "@safe-global/safe-apps-provider",
  "@safe-global/safe-apps-sdk",
  "@walletconnect/ethereum-provider",
  "accounts",
  "mppx/client",
];

const nextConfig: NextConfig = {
  // OG görselleri için gömülü fontlar serverless pakete dahil edilsin
  outputFileTracingIncludes: {
    "/api/**/*": ["./assets/fonts/**", "./node_modules/@fontsource/unbounded/files/*.woff", "./node_modules/@fontsource/manrope/files/*.woff"],
  },
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, ...Object.fromEntries(optionalStubs.map((m) => [m, false])) };
    return config;
  },
};

export default nextConfig;
