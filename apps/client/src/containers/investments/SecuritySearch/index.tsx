"use client";

import { useEffect, useId, useRef, useState } from "react";
import { searchSecuritiesAction, type SecurityHit } from "@/app/api/investments/actions/holding.action";

/**
 * One search for everything investable: type a name or code, pick a result, and the holding form
 * fills itself in (name, type, price source, ticker / fund, currency). Results are grouped
 * (crypto · US stocks & ETFs · Thai funds · SET stock); arrow keys + Enter work too.
 */
export function SecuritySearch({ onPick, labels }: {
  onPick: (hit: SecurityHit) => void;
  labels: { placeholder: string; searching: string; notFound: string; groups: Record<SecurityHit["group"], string> };
}) {
  const listId = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SecurityHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const query = q.trim();

  useEffect(() => {
    if (!query) {
      setHits([]); setLoading(false);
      return;
    }
    setLoading(true);
    const n = ++seq.current;
    const timer = setTimeout(async () => {
      const r = await searchSecuritiesAction(query);
      if (n !== seq.current) return; // a newer query is on its way
      setHits(r); setActive(r.length ? 0 : -1); setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const choose = (h: SecurityHit) => {
    setOpen(false);
    setQ("");
    onPick(h);
  };
  const show = open && query.length > 0;

  return (
    <div className="relative">
      <input
        className="input pr-9" value={q} placeholder={labels.placeholder} autoComplete="off"
        role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault(); // never submit the holding form from here
          if (!show || !hits.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(hits.length - 1, i + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter" && hits[active]) choose(hits[active]);
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {loading ? <span className="absolute right-3 top-2.5 size-4 animate-spin rounded-full border-2 border-line border-t-secondary" aria-hidden /> : null}
      {show ? (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-96 w-full overflow-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg">
          {hits.length === 0 ? (
            <li className="px-3 py-2 text-ink-3">{loading ? labels.searching : labels.notFound}</li>
          ) : hits.map((h, i) => (
            <li key={h.key} role="presentation">
              {i === 0 || hits[i - 1]!.group !== h.group ? (
                <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-3">{labels.groups[h.group]}</div>
              ) : null}
              <div id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={`flex cursor-pointer items-baseline gap-2 px-3 py-2 ${i === active ? "bg-surface-2" : "hover:bg-surface-2"}`}
                // mousedown + preventDefault: picks before the input's blur closes the list
                onMouseDown={(e) => { e.preventDefault(); choose(h); }}
                onMouseEnter={() => setActive(i)}>
                <span className="shrink-0 font-medium">{h.title}</span>
                {h.etf ? <span className="chip px-1.5 py-0 text-xs">ETF</span> : null}
                <span className="min-w-0 truncate text-xs text-ink-3">{h.subtitle}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
