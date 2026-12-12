import { strFromU8, unzipSync } from "fflate";

const MAX_UNZIPPED = 40 * 1024 * 1024; // refuse zip bombs

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITY[e.toLowerCase()]!);

/** Text of all <t> runs, without phonetic hints. */
const runs = (xml: string) =>
  decode([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

const colIndex = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** First worksheet of an .xlsx file as a grid of cell texts (values, not formulas). */
export function readXlsx(bytes: Uint8Array): string[][] {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      total += f.originalSize;
      if (total > MAX_UNZIPPED) throw new Error("xlsx too large");
      return f.name === "xl/sharedStrings.xml" || f.name === "xl/worksheets/sheet1.xml";
    },
  });
  const sheet = files["xl/worksheets/sheet1.xml"];
  if (!sheet) throw new Error("not an xlsx workbook");
  const shared = files["xl/sharedStrings.xml"];
  const strings = shared ? [...strFromU8(shared).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]!)) : [];

  const grid: string[][] = [];
  for (const row of strFromU8(sheet).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    for (const c of row[1]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]!;
      const ref = attrs.match(/\br="([A-Z]+)(\d+)"/);
      if (!ref || !c[2]) continue;
      const type = attrs.match(/\bt="(\w+)"/)?.[1];
      const v = c[2].match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const text = type === "s" ? strings[Number(v)] ?? "" : type === "inlineStr" ? runs(c[2]) : decode(v ?? "");
      if (!text) continue;
      const r = Number(ref[2]) - 1;
      (grid[r] ??= [])[colIndex(ref[1]!)] = text;
    }
  }
  return Array.from(grid, (r) => Array.from(r ?? [], (x) => x ?? ""));
}
