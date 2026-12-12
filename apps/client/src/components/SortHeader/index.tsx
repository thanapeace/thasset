import Link from "next/link";

export type SortDir = "asc" | "desc";

/** Parse ?sort=&dir= against the allowed keys. */
export function parseSort<K extends string>(sort: string | undefined, dir: string | undefined, keys: readonly K[], fallback: [K, SortDir]): [K, SortDir] {
  const k = keys.includes(sort as K) ? (sort as K) : fallback[0];
  return [k, dir === "asc" || dir === "desc" ? dir : k === fallback[0] ? fallback[1] : "asc"];
}

/** Stable sort by a key function; nulls last in both directions. */
export function sortRows<T>(rows: T[], key: (r: T) => string | number | null | undefined, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => {
      if (a.k == null || b.k == null) return a.k == null ? (b.k == null ? a.i - b.i : 1) : -1;
      const c = typeof a.k === "number" && typeof b.k === "number" ? a.k - b.k : String(a.k).localeCompare(String(b.k), "th");
      return c ? c * sign : a.i - b.i;
    })
    .map((x) => x.r);
}

/**
 * Clickable <th>: first click sorts by this column (numbers high→low, text A→Z), the next flips it.
 * `href(sort, dir)` builds the link keeping the page's other query params.
 */
export function SortHeader({ label, field, sort, dir, href, numeric = false, className = "" }: {
  label: string;
  field: string;
  sort: string;
  dir: SortDir;
  href: (sort: string, dir: SortDir) => string;
  numeric?: boolean;
  className?: string;
}) {
  const active = sort === field;
  const next: SortDir = active ? (dir === "asc" ? "desc" : "asc") : numeric ? "desc" : "asc";
  return (
    <th className={`th ${numeric ? "text-right" : ""} ${className}`} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={href(field, next)} scroll={false} className={`inline-flex items-center gap-1 hover:text-ink ${active ? "text-ink" : ""}`}>
        {label}
        <span aria-hidden className={active ? "" : "opacity-30"}>{active ? (dir === "asc" ? "↑" : "↓") : "↕"}</span>
      </Link>
    </th>
  );
}
