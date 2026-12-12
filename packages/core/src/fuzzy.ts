/** Edit distance with adjacent swaps (Damerau–Levenshtein, optimal string alignment). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * Case-insensitive "starts with, allowing a typo": 0 = exact prefix, 1–2 = that many typos
 * against the start of `text` (1 for short queries, 2 from 6 letters), null = no match.
 */
export function fuzzyPrefix(query: string, text: string): number | null {
  const q = query.toLowerCase().trim();
  const t = text.toLowerCase();
  if (!q) return null;
  if (t.startsWith(q)) return 0;
  if (q.length < 3) return null;
  const allowed = q.length >= 6 ? 2 : 1;
  let best = Infinity;
  // compare against the text's start, a letter shorter or longer (a missed or extra letter)
  for (const len of [q.length - 1, q.length, q.length + 1]) {
    if (len > 0 && len <= t.length) best = Math.min(best, editDistance(q, t.slice(0, len)));
  }
  return best <= allowed ? best : null;
}
