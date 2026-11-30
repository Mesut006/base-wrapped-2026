import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Türkçe karakterleri (ş, ğ, ı, İ…) destekleyen gömülü font (Fira Sans, OFL lisansı)
let cache: Promise<{ name: string; data: Buffer; weight: 400 | 700 | 900; style: "normal" }[]> | null = null;

export function ogFonts() {
  cache ??= Promise.all(
    ([["Regular", 400], ["Bold", 700], ["Black", 900]] as const).map(async ([file, weight]) => ({
      name: "Fira Sans",
      data: await readFile(path.join(process.cwd(), "assets/fonts", `FiraSans-${file}.ttf`)),
      weight,
      style: "normal" as const,
    })),
  );
  return cache;
}
