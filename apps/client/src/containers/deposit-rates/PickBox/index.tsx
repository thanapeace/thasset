"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/** The products picked for the simulation, kept in the URL (`?pick=12,34`) so they survive reloads. */
export function usePicks() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const picks = (sp.get("pick") ?? "").split(",").filter(Boolean);
  const set = (next: string[]) => {
    const q = new URLSearchParams(sp);
    if (next.length) q.set("pick", next.join(","));
    else for (const k of ["pick", "amt", "src", "mix"]) q.delete(k); // cleared: the recommended set too
    q.delete("detail");
    start(() => router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false }));
  };
  return { picks, pending, set };
}

/** Row checkbox: add / remove a product from the simulation. */
export function PickBox({ id, label }: { id: number; label: string }) {
  const { picks, set } = usePicks();
  const on = picks.includes(String(id));
  const [checked, setChecked] = useState(on); // ticks at once; the URL catches up
  useEffect(() => setChecked(on), [on]);
  return (
    <input type="checkbox" checked={checked} aria-label={label} title={label}
      className="shrink-0 cursor-pointer"
      onChange={() => {
        setChecked(!checked);
        set(on ? picks.filter((p) => p !== String(id)) : [...picks, String(id)]);
      }} />
  );
}
