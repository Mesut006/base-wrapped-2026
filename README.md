# Base Wrapped 2026 🔵

Cüzdanını bağla, 2026'da Base'de yaptıklarını kaydırmalı bir hikaye olarak gör, "Base kişiliğini" öğren ve hak ettiğin rozetleri (soulbound ERC-1155) zincir üzerinde al.

*Connect your wallet, see your 2026 on Base as a swipeable story, find your Base persona and claim soulbound badges for what you actually did.*

Base App ve Farcaster içinde **mini app** olarak, normal tarayıcıda da web sitesi olarak çalışır.

## Nasıl çalışır

```
Cüzdan ──► /api/wrapped ──► Coinbase CDP SQL API ──► istatistik + persona + rozet uygunluğu
                                                          │
Rozet al ─► /api/claim ──► sunucu EIP-712 imzası ─────────┘
            │
            └─► BaseWrappedBadges.claim(ids, deadline, imza)  →  rozetler mint edilir
```

- **Veri:** Etherscan ve Blockscout Base verisini artık ücretli veriyor; bu yüzden Coinbase'in [CDP SQL API](https://docs.cdp.coinbase.com/data/sql-api)'si kullanılıyor (ayda 1.000 sorgu ücretsiz, cüzdan başına 2 sorgu, sonuçlar 6 saat önbellekte). Normal cüzdanlarda gönderilen işlemler, smart wallet'larda (Base Account) ERC-4337 user operation'ları sayılır.
- **Spam koruması:** NFT mint sayısına sadece kullanıcının kendi başlattığı işlemlerdeki mint'ler, token sayısına sadece gönderilen token'lar girer. Airdrop spam'i sayılmaz.
- **Rozet güvenliği:** Uygunluk sunucuda hesaplanır ve imzalanır. Kontrat imzayı `msg.sender`'a bağlar, yani bir imzayı sadece o cüzdan kullanabilir. Rozetler devredilemez (soulbound) ve her rozet cüzdan başına bir kez alınır.

## Rozetler

| id | Rozet | Koşul |
|---|---|---|
| 1 | 🔵 Base Vatandaşı | 2026'da en az 1 işlem |
| 2 | 📅 Müdavim | 30 farklı gün aktif |
| 3 | 🏛️ Sadık | 100 farklı gün aktif |
| 4 | 💯 Yüzbaşı | 100+ işlem |
| 5 | ⚡ Güç Kullanıcısı | 1.000+ işlem |
| 6 | 🔥 Seri | 7 gün üst üste işlem |
| 7 | 🛠️ Builder | En az 1 kontrat deploy |
| 8 | 🖼️ Koleksiyoncu | 5+ NFT mint |
| 9 | 🧭 Kaşif | 25+ farklı adresle etkileşim |
| 10 | 🪙 Token Avcısı | 10+ farklı token gönderimi |
| 11 | 🌅 Erkenci | Yılın ilk işlemi Ocak'ta |
| 12 | 🦉 Gece Kuşu | İşlemlerin %25'inden fazlası 00:00–05:00 arası |

Koşullar `src/lib/badges.ts` içinde. Rozet eklerseniz kontratta `setMaxBadgeId` ile üst sınırı artırın; mevcut id'leri değiştirmeyin.

## Proje yapısı

```
contracts/BaseWrappedBadges.sol   Rozet kontratı (ERC-1155, soulbound, EIP-712 claim)
contracts/test/                   Kontrat testleri (bellek içi EVM)
scripts/compile.mjs               solc ile derleme → contracts/out + src/lib/badgesAbi.ts
scripts/deploy.mjs                Deploy (Base Sepolia / Base)
src/lib/cdp.ts                    Zincir verisini çeken katman (CDP SQL)
src/lib/stats.ts                  İstatistik hesaplama (saf fonksiyon, testli)
src/lib/badges.ts                 Rozetler ve persona kuralları
src/app/WrappedApp.tsx            Hikaye arayüzü, claim ve paylaşım
src/app/api/…                     wrapped, claim, og (paylaşım kartı), badge metadata/görsel
src/app/.well-known/farcaster.json  Mini app manifesti
```

## Yerelde çalıştırma

```bash
npm install
cp .env.example .env.local     # WRAPPED_MOCK=1 ile sahte veriyle deneyebilirsiniz
npm run dev                    # http://localhost:3000
npm test                       # istatistik ve veri katmanı testleri
npm run test:contracts         # kontrat testleri
```

## Yayına alma (adım adım)

1. **Signer cüzdanı oluşturun.** Sadece imza atmak için yeni bir cüzdan; içine para koymaya gerek yok. Özel anahtarı `SIGNER_PRIVATE_KEY` olacak, adresi deploy'da kullanılacak.
2. **Vercel'e deploy edin.** Repoyu Vercel'e bağlayın, `.env.example`'daki değişkenleri girin (`NEXT_PUBLIC_URL` = Vercel adresi). Bu aşamada `NEXT_PUBLIC_BADGE_CONTRACT` boş kalabilir.
3. **Kontratı önce testnet'e deploy edin:**
   ```bash
   DEPLOYER_PRIVATE_KEY=0x... SIGNER_ADDRESS=0x... \
   BADGE_BASE_URI=https://<vercel-adresiniz>/api/badge/ \
   npm run deploy:sepolia
   ```
   Çıkan adresi Vercel'de `NEXT_PUBLIC_BADGE_CONTRACT` olarak girip yeniden deploy edin, claim'i deneyin.
4. **Canlıya geçiş:** Aynı komutu `npm run deploy:base` ile çalıştırın, `NEXT_PUBLIC_CHAIN=base` ve yeni adresi girin. Kontratı Basescan/Blockscout'ta doğrulatın (verify).
5. **Mini app manifesti:** Base Build ya da Farcaster manifest aracında domain'inizi imzalayın, çıkan `header/payload/signature` değerlerini `FARCASTER_*` değişkenlerine girin. Sonra uygulamayı Base.dev'de doğrulatın.

## Lisans

MIT. Paylaşım görsellerinde kullanılan Fira Sans fontu SIL Open Font License altındadır (`assets/fonts/OFL-FiraSans.txt`).
