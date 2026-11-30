// Rozet kontratı testleri: bellek içi EVM (tevm) üzerinde gerçek bytecode ile çalışır.
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryClient } from "@tevm/memory-client";
import { parseEther, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import artifact from "../out/BaseWrappedBadges.json";
import { signClaim } from "../../src/lib/claimSignature";

const abi = artifact.abi;
const bytecode = artifact.bytecode as Hex;

const owner = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const signerKey = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" as Hex;
const signer = privateKeyToAccount(signerKey);
const alice = privateKeyToAccount("0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6");
const bob = privateKeyToAccount("0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a");

type Client = ReturnType<typeof createMemoryClient>;
let client: Client;
let contract: Address;
let chainId: number;

async function send(account: typeof alice, functionName: string, args: unknown[], value = 0n) {
  // Önce simülasyon: revert olursa özel hata adıyla fırlatır
  await client.simulateContract({ account, address: contract, abi, functionName, args, value } as never);
  const hash = await client.writeContract({ account, address: contract, abi, functionName, args, value, gas: 1_000_000n, chain: null } as never);
  await client.mine({ blocks: 1 });
  const receipt = await client.getTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`reverted: ${functionName}`);
  return receipt;
}

async function read<T>(functionName: string, args: unknown[] = []): Promise<T> {
  return (await client.readContract({ address: contract, abi, functionName, args } as never)) as T;
}

async function expectRevert(p: Promise<unknown>, errorName: string) {
  await expect(p).rejects.toThrow(new RegExp(errorName));
}

async function now() {
  const b = await client.getBlock();
  return b.timestamp;
}

async function sig(to: Address, ids: number[], deadline: bigint, key: Hex = signerKey) {
  return signClaim({ privateKey: key, chainId, contract, to, badgeIds: ids.map(BigInt), deadline });
}

beforeEach(async () => {
  client = createMemoryClient();
  for (const a of [owner, alice, bob]) await client.setBalance({ address: a.address, value: parseEther("10") });
  const hash = await client.deployContract({
    account: owner,
    abi,
    bytecode,
    args: [owner.address, signer.address, "https://example.com/badges/", 10n],
    chain: null,
  } as never);
  await client.mine({ blocks: 1 });
  const receipt = await client.getTransactionReceipt({ hash });
  contract = receipt.contractAddress as Address;
  chainId = await client.getChainId();
});

describe("BaseWrappedBadges", () => {
  it("geçerli imzayla rozetleri mint eder", async () => {
    const deadline = (await now()) + 3600n;
    await send(alice, "claim", [[1n, 3n], deadline, await sig(alice.address, [1, 3], deadline)]);
    expect(await read<bigint>("balanceOf", [alice.address, 1n])).toBe(1n);
    expect(await read<bigint>("balanceOf", [alice.address, 3n])).toBe(1n);
    expect(await read<bigint>("balanceOf", [alice.address, 2n])).toBe(0n);
    expect(await read<boolean>("claimed", [alice.address, 3n])).toBe(true);
  });

  it("başkasının imzasını kullanamazsın (imza msg.sender'a bağlı)", async () => {
    const deadline = (await now()) + 3600n;
    const aliceSig = await sig(alice.address, [1], deadline);
    await expectRevert(send(bob, "claim", [[1n], deadline, aliceSig]), "InvalidSignature");
  });

  it("imzalanmamış rozet eklenemez", async () => {
    const deadline = (await now()) + 3600n;
    const s = await sig(alice.address, [1], deadline);
    await expectRevert(send(alice, "claim", [[1n, 2n], deadline, s]), "InvalidSignature");
  });

  it("yanlış signer reddedilir", async () => {
    const deadline = (await now()) + 3600n;
    const fake = "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba" as Hex;
    await expectRevert(send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline, fake)]), "InvalidSignature");
  });

  it("süresi geçmiş imza reddedilir", async () => {
    const deadline = (await now()) - 1n;
    await expectRevert(send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline)]), "SignatureExpired");
  });

  it("aynı rozet iki kez alınamaz, yenileri eklenebilir", async () => {
    const deadline = (await now()) + 3600n;
    await send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline)]);
    await expectRevert(send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline)]), "NothingToClaim");
    await send(alice, "claim", [[1n, 2n], deadline, await sig(alice.address, [1, 2], deadline)]);
    expect(await read<bigint>("balanceOf", [alice.address, 1n])).toBe(1n);
    expect(await read<bigint>("balanceOf", [alice.address, 2n])).toBe(1n);
  });

  it("geçersiz rozet id'si reddedilir", async () => {
    const deadline = (await now()) + 3600n;
    await expectRevert(send(alice, "claim", [[11n], deadline, await sig(alice.address, [11], deadline)]), "InvalidBadge");
    await expectRevert(send(alice, "claim", [[0n], deadline, await sig(alice.address, [0], deadline)]), "InvalidBadge");
  });

  it("rozetler devredilemez (soulbound)", async () => {
    const deadline = (await now()) + 3600n;
    await send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline)]);
    await expectRevert(send(alice, "safeTransferFrom", [alice.address, bob.address, 1n, 1n, "0x"]), "Soulbound");
    await expectRevert(send(alice, "setApprovalForAll", [bob.address, true]), "Soulbound");
  });

  it("mint ücreti uygulanır ve owner çekebilir", async () => {
    const price = parseEther("0.0001");
    await send(owner, "setMintPrice", [price]);
    const deadline = (await now()) + 3600n;
    const s = await sig(alice.address, [1], deadline);
    await expectRevert(send(alice, "claim", [[1n], deadline, s]), "WrongPayment");
    await send(alice, "claim", [[1n], deadline, s], price);
    expect(await client.getBalance({ address: contract })).toBe(price);
    await send(owner, "withdraw", [bob.address]);
    expect(await client.getBalance({ address: contract })).toBe(0n);
  });

  it("admin fonksiyonları sadece owner", async () => {
    await expectRevert(send(alice, "setSigner", [alice.address]), "OwnableUnauthorizedAccount");
    await expectRevert(send(alice, "setMintPrice", [1n]), "OwnableUnauthorizedAccount");
    await expectRevert(send(alice, "withdraw", [alice.address]), "OwnableUnauthorizedAccount");
  });

  it("claim'ler kapatılabilir", async () => {
    await send(owner, "setClaimsOpen", [false]);
    const deadline = (await now()) + 3600n;
    await expectRevert(send(alice, "claim", [[1n], deadline, await sig(alice.address, [1], deadline)]), "ClaimsClosed");
  });

  it("uri id'ye göre üretilir", async () => {
    expect(await read<string>("uri", [4n])).toBe("https://example.com/badges/4.json");
  });
});
