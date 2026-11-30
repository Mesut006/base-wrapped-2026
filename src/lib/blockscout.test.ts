import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchActivity } from "./blockscout";

const ME = "0x00000000000000000000000000000000000000Aa";
const me = ME.toLowerCase();

function rawTx(i: number, over: Record<string, string> = {}) {
  return {
    hash: `0xHASH${i}`, timeStamp: String(1767225600 + i * 60), from: me, to: "0x00000000000000000000000000000000000000c1",
    input: "0xa9059cbb", isError: "0", txreceipt_status: "1", gasUsed: "21000", gasPrice: "1000000", value: "0", contractAddress: "", ...over,
  };
}

function mockFetch(routes: (url: URL) => unknown) {
  const calls: URL[] = [];
  vi.stubGlobal("fetch", async (input: URL | string) => {
    const url = new URL(String(input));
    calls.push(url);
    return new Response(JSON.stringify(routes(url)), { status: 200 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchActivity (Blockscout, sahte fetch ile)", () => {
  it("EOA: sayfalama, filtreler ve alan dönüşümü", async () => {
    const page1 = Array.from({ length: 1000 }, (_, i) => rawTx(i));
    const page2 = [rawTx(1000, { to: "", contractAddress: "0xnew", input: "0x6080" }), rawTx(1001, { isError: "1" })];
    const calls = mockFetch((u) => {
      if (u.pathname.startsWith("/api/v2/addresses/")) return { is_contract: false, name: null };
      const action = u.searchParams.get("action");
      if (action === "txlist") return { status: "1", message: "OK", result: u.searchParams.get("page") === "1" ? page1 : page2 };
      return { status: "0", message: "No transactions found", result: [] };
    });

    const r = await fetchActivity(ME);
    expect(r.isSmartWallet).toBe(false);
    expect(r.txs).toHaveLength(1002);
    expect(r.truncated).toBe(false);
    const deploy = r.txs.find((t) => t.hash === "0xhash1000")!;
    expect(deploy.isDeploy).toBe(true);
    expect(deploy.to).toBeNull();
    expect(r.txs.find((t) => t.hash === "0xhash1001")!.success).toBe(false);
    expect(r.txs[0].feeWei).toBe(21000n * 1000000n);

    const txlist = calls.filter((c) => c.searchParams.get("action") === "txlist");
    expect(txlist).toHaveLength(2);
    expect(txlist[0].searchParams.get("filter_by")).toBe("from");
    expect(txlist[0].searchParams.get("start_timestamp")).toBe("1767225600");
    expect(txlist[0].searchParams.get("address")).toBe(me);
  });

  it("smart wallet: user operation'ları ekler, yıl dışını atar", async () => {
    mockFetch((u) => {
      if (u.pathname.startsWith("/api/v2/addresses/")) return { is_contract: true, name: "CoinbaseSmartWallet" };
      if (u.pathname.includes("account-abstraction")) {
        return {
          items: [
            { hash: "0xop1", transaction_hash: "0xTX1", timestamp: "2026-06-01T10:00:00.000000Z", status: true, fee: "5000", target: { hash: "0xAPP" } },
            { hash: "0xop2", transaction_hash: "0xTX2", timestamp: "2025-12-31T10:00:00.000000Z", status: true, fee: "5000" },
          ],
          next_page_params: { page_token: "x" },
        };
      }
      return { status: "0", message: "No transactions found", result: [] };
    });
    const r = await fetchActivity(ME);
    expect(r.isSmartWallet).toBe(true);
    expect(r.txs).toHaveLength(1);
    expect(r.txs[0]).toMatchObject({ hash: "0xtx1", to: "0xapp", feeWei: 5000n, success: true });
  });

  it("user op uç noktası yoksa çökmez", async () => {
    mockFetch((u) => {
      if (u.pathname.startsWith("/api/v2/addresses/")) return { is_contract: true };
      if (u.pathname.includes("account-abstraction")) throw new Error("404");
      return { status: "0", message: "No transactions found", result: [] };
    });
    const r = await fetchActivity(ME);
    expect(r.txs).toHaveLength(0);
  });
});
