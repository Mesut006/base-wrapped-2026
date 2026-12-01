import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activitySql, rowsToActivity, transfersSql, type ActivityRow, type TransferRow } from "./cdp";
import { computeStats } from "./stats";

const ME = "0x00000000000000000000000000000000000000aa";
const PAD = "0x000000000000000000000000" + ME.slice(2);
const ZPAD = "0x" + "0".repeat(64);
const OTHER = "0x000000000000000000000000" + "b".repeat(40);
const JAN1 = 1767225600;

describe("SQL", () => {
  it("adres ve yıl aralığı sorguya girer", () => {
    const a = activitySql(ME);
    expect(a).toContain(`from_address = '${ME}'`);
    expect(a).toContain(`sender = '${ME}'`);
    expect(a).toContain("'2026-01-01 00:00:00'");
    expect(a).toContain("'2027-01-01 00:00:00'");
    expect(a).toContain("UNION ALL");
    expect(a).not.toContain("input");
    const t = transfersSql(ME, [100, 200], ["2026-03-01"]);
    expect(t).toContain("block_number IN (100,200)");
    expect(t).toContain("toDate(block_timestamp) IN ('2026-03-01')");
    expect(t).toContain(`has(topics, '${PAD}')`);
    expect(t).toContain("Transfer(address,address,uint256)");
  });
});

describe("rowsToActivity", () => {
  const rows: ActivityRow[] = [
    { kind: "tx", hash: "0xA", ts: JAN1 + 10, target: "0x00000000000000000000000000000000000000C1", value: "1000000000000000000", fee: "0", ok: 1 },
    { kind: "tx", hash: "0xB", ts: String(JAN1 + 20), target: "0x00000000000000000000000000000000000000c1", value: "0", fee: "0", ok: 1 },
    { kind: "tx", hash: "0xC", ts: JAN1 + 30, target: "", value: "0", fee: "0", ok: 1 }, // deploy
    { kind: "op", hash: "0xD", ts: JAN1 + 40, target: "", value: "0", fee: "5000", ok: 0 },
  ];
  const transfers: TransferRow[] = [
    // ERC-20 gönderim
    { hash: "0xB", ts: JAN1 + 20, contract: "0xTOKEN", sig: "Transfer(address,address,uint256)", n: 3, t2: PAD, t3: OTHER, t4: null },
    // aynı olayın tekrarı (yinelenen satır) sayılmamalı
    { hash: "0xB", ts: JAN1 + 20, contract: "0xTOKEN", sig: "Transfer(address,address,uint256)", n: 3, t2: PAD, t3: OTHER, t4: null },
    // ERC-721 mint, kendi tx'imde
    { hash: "0xB", ts: JAN1 + 20, contract: "0xNFT", sig: "Transfer(address,address,uint256)", n: 4, t2: ZPAD, t3: PAD, t4: "0x01" },
    // ERC-1155 mint (operator, from, to)
    { hash: "0xA", ts: JAN1 + 10, contract: "0x1155", sig: "TransferSingle(address,address,address,uint256,uint256)", n: 4, t2: OTHER, t3: ZPAD, t4: PAD },
    // spam NFT airdrop: başkasının tx'i
    { hash: "0xSPAM", ts: JAN1 + 50, contract: "0xSPAMNFT", sig: "Transfer(address,address,uint256)", n: 4, t2: ZPAD, t3: PAD, t4: "0x02" },
  ];

  it("işlemleri ve transferleri doğru dönüştürür", () => {
    const r = rowsToActivity(ME, rows, transfers, false);
    expect(r.isSmartWallet).toBe(true);
    const byHash = Object.fromEntries(r.txs.map((t) => [t.hash, t]));
    expect(byHash["0xa"]).toMatchObject({ isContractCall: true, valueWei: 10n ** 18n, to: "0x00000000000000000000000000000000000000c1" });
    expect(byHash["0xb"].isContractCall).toBe(true);
    expect(byHash["0xc"]).toMatchObject({ isDeploy: true, to: null });
    expect(byHash["0xd"]).toMatchObject({ isDeploy: false, isContractCall: false, success: false, feeWei: 5000n });
    expect(r.tokenTransfers).toHaveLength(1);
    expect(r.tokenTransfers[0]).toMatchObject({ from: ME, contract: "0xtoken" });
    expect(r.nftTransfers).toHaveLength(3);
  });

  it("istatistiklerle uçtan uca", () => {
    const s = computeStats(rowsToActivity(ME, rows, transfers, false));
    expect(s.txCount).toBe(3); // 0xD başarısız
    expect(s.failedTxCount).toBe(1);
    expect(s.contractsDeployed).toBe(1);
    expect(s.uniqueContracts).toBe(1);
    expect(s.nftMints).toBe(2); // spam hariç
    expect(s.tokensTouched).toBe(1);
    expect(s.ethSent).toBe(1);
  });
});

describe("fetchActivity (sahte fetch)", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.CDP_CLIENT_API_KEY = ' "test-key" ';
    delete process.env.CDP_API_KEY_ID;
    delete process.env.CDP_API_KEY_SECRET;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("Bearer anahtarla sorgu atar; transfer sorgusu düşerse devam eder", async () => {
    const calls: { auth: string; sql: string }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push({ auth: (init.headers as Record<string, string>).authorization, sql: body.sql });
      if (body.sql.includes("base.events")) return new Response(JSON.stringify({ errorType: "internal_server_error" }), { status: 500 });
      return new Response(JSON.stringify({ result: [rows0] }), { status: 200 });
    });
    const rows0 = { kind: "tx", hash: "0x1", ts: JAN1 + 5, target: "0xabc", value: "0", fee: "0", ok: 1 };
    const { fetchActivity } = await import("./cdp");
    const r = await fetchActivity("0x00000000000000000000000000000000000000AA");
    expect(calls.filter((c) => c.sql.includes("base.transactions")).length).toBeGreaterThan(0);
    expect(calls.every((c) => c.auth === "Bearer test-key")).toBe(true);
    expect(r.txs.length).toBeGreaterThan(0);
    expect(r.tokenTransfers).toHaveLength(0);
  });

  it("Ed25519 secret key ile JWT üretir", async () => {
    const { generateKeyPairSync } = await import("node:crypto");
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const seed = privateKey.export({ type: "pkcs8", format: "der" }).subarray(-32);
    const pub = publicKey.export({ type: "spki", format: "der" }).subarray(-32);
    process.env.CDP_API_KEY_ID = "1234abcd-0000-0000-0000-000000000000";
    process.env.CDP_API_KEY_SECRET = Buffer.concat([seed, pub]).toString("base64");
    let auth = "";
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      auth = (init.headers as Record<string, string>).authorization;
      return new Response(JSON.stringify({ result: [] }), { status: 200 });
    });
    const { runSql } = await import("./cdp");
    await runSql("SELECT 1");
    expect(auth).toMatch(/^Bearer eyJ[\w-]+\.[\w-]+\.[\w-]+$/);
  });

  it("EC (PEM, kaçışlı satır sonu) secret key ile JWT üretir", async () => {
    const { generateKeyPairSync } = await import("node:crypto");
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const pem = privateKey.export({ type: "sec1", format: "pem" }).toString();
    process.env.CDP_API_KEY_ID = "organizations/x/apiKeys/y";
    process.env.CDP_API_KEY_SECRET = pem.replace(/\n/g, "\\n"); // Vercel'deki gibi kaçışlı
    let auth = "";
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      auth = (init.headers as Record<string, string>).authorization;
      return new Response(JSON.stringify({ result: [] }), { status: 200 });
    });
    const { runSql } = await import("./cdp");
    await runSql("SELECT 1");
    expect(auth).toMatch(/^Bearer eyJ[\w-]+\.[\w-]+\.[\w-]+$/);
    const payload = JSON.parse(Buffer.from(auth.split(".")[1], "base64url").toString());
    expect(payload.uris?.[0] ?? payload.uri).toContain("POST api.cdp.coinbase.com/platform/v2/data/query/run");
  });

  it("yılı çeyreklere böler, sınıra takılan parçayı tekrar böler", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      const sql: string = JSON.parse(String(init.body)).sql;
      const from = sql.match(/timestamp >= '([^']+)'/)![1];
      const to = sql.match(/timestamp < '([^']+)'/)![1];
      if (sql.includes("base.events")) return new Response(JSON.stringify({ result: [] }), { status: 200 });
      seen.push(`${from}|${to}`);
      // 1. çeyrek çok büyük; ikiye bölününce çalışır
      if (from.startsWith("2026-01-01") && to.startsWith("2026-04-01")) {
        return new Response('{"errorMessage":"Query scanned more data than the per-query limit allows (limit: 93.13 GiB)"}', { status: 400 });
      }
      return new Response(JSON.stringify({ result: [{ kind: "tx", hash: `0x${from}`, ts: JAN1 + 1, target: "0xabc", value: "0", fee: "0", ok: 1 }] }), { status: 200 });
    });
    const { fetchActivity } = await import("./cdp");
    const r = await fetchActivity(ME);
    vi.useRealTimers();
    expect(seen).toHaveLength(6); // 4 çeyrek + 1. çeyreğin iki yarısı
    expect(r.txs).toHaveLength(5);
  });

  it("transferleri aktif günler ve bloklarla, sınırlı gruplar halinde sorgular", async () => {
    const sqls: string[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      const sql: string = JSON.parse(String(init.body)).sql;
      sqls.push(sql);
      if (sql.includes("base.events")) {
        // Çok günlü sorgular sınırı aşsın; bölünce çalışsın
        const days = (sql.match(/toDate\(block_timestamp\) IN \(([^)]*)\)/)![1].match(/'/g)!.length) / 2;
        if (days > 12) return new Response('{"errorMessage":"Query scanned more data than the per-query limit allows"}', { status: 400 });
        return new Response(JSON.stringify({ result: [{ hash: "0xt", ts: JAN1 + 1, contract: "0xtok", sig: "Transfer(address,address,uint256)", n: 3, t2: PAD, t3: OTHER, t4: null }] }), { status: 200 });
      }
      if (!sql.includes("'2026-01-01 00:00:00'")) return new Response(JSON.stringify({ result: [] }), { status: 200 });
      // 1. çeyrekte 60 farklı günde, günde 2 blok
      const rows = Array.from({ length: 120 }, (_, i) => ({ kind: "tx", bn: 38_000_000 + i, hash: `0x${i}`, ts: JAN1 + Math.floor(i / 2) * 86400 + 60, target: "0xabc", value: "0", fee: "0", ok: 1 }));
      return new Response(JSON.stringify({ result: rows }), { status: 200 });
    });
    const { fetchActivity } = await import("./cdp");
    const r = await fetchActivity(ME);
    const ev = sqls.filter((s) => s.includes("base.events"));
    expect(ev.every((s) => s.length < 10_000)).toBe(true);
    expect(r.warnings).toEqual([]);
    expect(r.tokenTransfers.length).toBe(1); // tekrar eden olay tekilleşir
    // 60 gün → 24+24+12 gün → 24'lük iki grup ikiye bölünür → 3 + 4 = 7 sorgu
    expect(r.queries!.transferQueries).toBe(7);
  });

  it("geçersiz adresi reddeder (SQL'e girmez)", async () => {
    const { fetchActivity } = await import("./cdp");
    await expect(fetchActivity("0xabc' OR 1=1 --")).rejects.toThrow("Geçersiz adres");
  });

  it("anlamlı hata mesajı", async () => {
    vi.stubGlobal("fetch", async () => new Response('{"errorType":"unauthorized"}', { status: 401 }));
    const { fetchActivity } = await import("./cdp");
    await expect(fetchActivity(ME)).rejects.toThrow(/CDP activity .* 401 .*client key: test-k…, 8 karakter/);
  });
});
