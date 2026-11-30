// Kontratı solc (npm) ile derler: contracts/out/BaseWrappedBadges.json ve src/lib/badgesAbi.ts üretir.
import solc from "solc";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const file = "BaseWrappedBadges.sol";
const source = fs.readFileSync(path.join(root, "contracts", file), "utf8");

const input = {
  language: "Solidity",
  sources: { [file]: { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: process.env.EVM_VERSION || "cancun",
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};

function findImports(p) {
  const candidates = [path.join(root, "node_modules", p)];
  for (const c of candidates) if (fs.existsSync(c)) return { contents: fs.readFileSync(c, "utf8") };
  return { error: `Not found: ${p}` };
}

const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
const errors = (out.errors || []).filter((e) => e.severity === "error");
for (const e of out.errors || []) console[e.severity === "error" ? "error" : "warn"](e.formattedMessage);
if (errors.length) process.exit(1);

const c = out.contracts[file].BaseWrappedBadges;
const artifact = { abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, compiler: solc.version() };
fs.mkdirSync(path.join(root, "contracts", "out"), { recursive: true });
fs.writeFileSync(path.join(root, "contracts", "out", "BaseWrappedBadges.json"), JSON.stringify(artifact, null, 2));
fs.writeFileSync(
  path.join(root, "src", "lib", "badgesAbi.ts"),
  `// Otomatik üretildi: npm run compile\nexport const badgesAbi = ${JSON.stringify(c.abi, null, 2)} as const;\n`,
);
console.log(`Derlendi (${solc.version()}), bytecode ${c.evm.bytecode.object.length / 2} bayt`);
