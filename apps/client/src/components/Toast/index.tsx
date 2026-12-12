"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Tone = "success" | "error";
type Toast = { id: number; text: string; tone: Tone };

const ToastContext = createContext<(text: string, tone?: Tone) => void>(() => {});

/** Show a short message at the bottom of the screen: `const toast = useToast(); toast("Saved")`. */
export const useToast = () => useContext(ToastContext);

const SHOW_MS = 3200;

/** Holds the toasts; lives in the root layout so a toast outlives the page change that follows a save. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);
  const show = useCallback((text: string, tone: Tone = "success") => {
    const id = next.current++;
    setToasts((all) => [...all.slice(-2), { id, text, tone }]);
    timers.current.set(id, setTimeout(() => dismiss(id), SHOW_MS));
  }, [dismiss]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id}
            className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-surface shadow-lg">
            <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${t.tone === "success" ? "bg-pos text-white" : "bg-neg text-white"}`}>
              {t.tone === "success" ? "✓" : "!"}
            </span>
            <span className="min-w-0 flex-1">{t.text}</span>
            <button type="button" onClick={() => dismiss(t.id)} className="opacity-60 transition hover:opacity-100" aria-label="✕">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
