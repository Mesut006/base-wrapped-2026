import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

type Font = { name: string; data: Buffer; weight: 400 | 700 | 900; style: "normal" };

// Sitedeki fontların aynısı (Unbounded başlık, Manrope metin). latin + latin-ext (Türkçe karakterler).
// Fira Sans yedek olarak kalır.
const FILES: [string, string, Font["weight"]][] = [
  ["Unbounded", "node_modules/@fontsource/unbounded/files/unbounded-latin-900-normal.woff", 900],
  ["Unbounded", "node_modules/@fontsource/unbounded/files/unbounded-latin-ext-900-normal.woff", 900],
  ["Unbounded", "node_modules/@fontsource/unbounded/files/unbounded-latin-700-normal.woff", 700],
  ["Unbounded", "node_modules/@fontsource/unbounded/files/unbounded-latin-ext-700-normal.woff", 700],
  ["Manrope", "node_modules/@fontsource/manrope/files/manrope-latin-700-normal.woff", 700],
  ["Manrope", "node_modules/@fontsource/manrope/files/manrope-latin-ext-700-normal.woff", 700],
  ["Fira Sans", "assets/fonts/FiraSans-Bold.ttf", 700],
  ["Fira Sans", "assets/fonts/FiraSans-Black.ttf", 900],
];

let cache: Promise<Font[]> | null = null;

export function ogFonts() {
  cache ??= Promise.all(
    FILES.map(async ([name, file, weight]) => ({ name, data: await readFile(path.join(process.cwd(), file)), weight, style: "normal" as const })),
  );
  return cache;
}
