"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Panel that slides in from the right over a dimmed page. It is open while rendered; closing
 * (✕, Esc, or a click on the backdrop) goes to `closeHref`, the same page without the param that opened it.
 */
export function Drawer({ title, subtitle, closeHref, closeLabel, children }: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  closeHref: string;
  closeLabel: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => {
    setShown(false);
    setTimeout(() => router.push(closeHref, { scroll: false }), 200);
  };
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    panel.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // a modal over the drawer takes Esc for itself
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[data-modal]") && close();
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(id); document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeHref]);
  return (
    <div className="fixed inset-0 z-50">
      <div aria-hidden onClick={close} className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} tabIndex={-1}
        className={`absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-surface shadow-2xl outline-none transition-transform duration-200 ease-out ${shown ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-sm text-ink-2">{subtitle}</div> : null}
          </div>
          <button type="button" onClick={close} className="icon-btn text-lg leading-none" aria-label={closeLabel}>✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 [--card-pad:1.25rem]">{children}</div>
      </div>
    </div>
  );
}
