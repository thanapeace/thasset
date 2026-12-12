"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const ModalContext = createContext<{ close: () => void } | null>(null);

/** Inside a modal: its `close()` (forms close it after a successful save); null elsewhere. */
export const useModal = () => useContext(ModalContext);

/**
 * Dialog centred over a dimmed page. It is open while rendered; closing (✕, Esc, a click on the
 * backdrop, or a successful save inside it) goes to `closeHref`, the page without the param that opened it.
 */
export function Modal({ title, closeHref, closeLabel, children, wide = false }: {
  title: React.ReactNode;
  closeHref: string;
  closeLabel: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setShown(false);
    setTimeout(() => router.push(closeHref, { scroll: false }), 150);
  }, [router, closeHref]);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    panel.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(id); document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [close]);

  return (
    <ModalContext.Provider value={{ close }}>
      <div data-modal className="fixed inset-0 z-[55] grid place-items-center p-4">
        <div aria-hidden onClick={close} className={`absolute inset-0 bg-black/40 transition-opacity duration-150 ${shown ? "opacity-100" : "opacity-0"}`} />
        <div ref={panel} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} tabIndex={-1}
          className={`relative flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-2xl bg-surface shadow-2xl outline-none transition duration-150 ease-out ${wide ? "max-w-4xl" : "max-w-2xl"} ${shown ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="text-xl font-semibold">{title}</h2>
            <button type="button" onClick={close} className="icon-btn text-lg leading-none" aria-label={closeLabel}>✕</button>
          </div>
          <div className="overflow-y-auto px-5 py-4 [--card-pad:1.25rem]">{children}</div>
        </div>
      </div>
    </ModalContext.Provider>
  );
}
