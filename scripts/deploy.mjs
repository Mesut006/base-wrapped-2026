// Rozet kontratını deploy eder.
// Kullanım:
//   DEPLOYER_PRIVATE_KEY=0x... SIGNER_ADDRESS=0x... BADGE_BASE_URI=https://<site>/api/badge/ \
//     node scripts/deploy.mjs base-sepolia      (ya da: base)
// Özel anahtarınızı asla repoya koymayın; sadece terminalde ortam değişkeni olarak verin.
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const network = process.argv[2] || "base-sepolia";
const chain = network === "base" ? base : network === "base-sepolia" ? baseSepolia : null;
if (!chain) throw new Error("Ağ 'base' ya da 'base-sepolia' olmalı");

const { DEPLOYER_PRIVATE_KEY, SIGNER_ADDRESS, BADGE_BASE_URI, RPC_URL } = process.env;
if (!DEPLOYER_PRIVATE_KEY || !SIGNER_ADDRESS || !BADGE_BASE_URI) {
  throw new Error("DEPLOYER_PRIVATE_KEY, SIGNER_ADDRESS ve BADGE_BASE_URI gerekli");
}

const { abi, bytecode } = JSON.parse(fs.readFileSync(path.join(root, "contracts/out/BaseWrappedBadges.json"), "utf8"));
// src/lib/badges.ts içindeki en büyük rozet id'si ile aynı olmalı
const maxBadgeId = BigInt(process.env.MAX_BADGE_ID || 12);

const account = privateKeyToAccount(DEPLOYER_PRIVATE_KEY);
const transport = http(RPC_URL);
const wallet = createWalletClient({ account, chain, transport });
const pub = createPublicClient({ chain, transport });

console.log(`Ağ: ${chain.name}\nDeployer/owner: ${account.address}\nSigner: ${SIGNER_ADDRESS}\nmaxBadgeId: ${maxBadgeId}`);
const hash = await wallet.deployContract({ abi, bytecode, args: [account.address, SIGNER_ADDRESS, BADGE_BASE_URI, maxBadgeId] });
console.log(`Tx: ${hash} — onay bekleniyor...`);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log(`\nKontrat adresi: ${receipt.contractAddress}`);
console.log(`.env dosyasına ekleyin: NEXT_PUBLIC_BADGE_CONTRACT=${receipt.contractAddress}`);
