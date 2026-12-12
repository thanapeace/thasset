"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Infinite scroll for server-rendered lists: when this comes into view, the page reloads with
 * `next` (the same URL showing more rows) without jumping to the top. A button stays as a
 * fallback (keyboard, no IntersectionObserver).
 */
export function LoadMore({ next, status, labels }: {
  next: string | null;
  /** e.g. "แสดง 50 จาก 697 รายการ" */
  status: string;
  labels: { more: string; loading: string };
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const load = () => { if (next && !pending) start(() => router.replace(next, { scroll: false })); };

  useEffect(() => {
    const el = ref.current;
    if (!el || !next || pending || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) load(); }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, pending]);

  return (
    <div ref={ref} className="mt-3 flex items-center justify-center gap-3 text-xs text-ink-3" aria-live="polite">
      <span>{status}</span>
      {next ? (
        pending ? (
          <span className="inline-flex items-center gap-2">
            <span className="size-4 animate-spin rounded-full border-2 border-line border-t-secondary" aria-hidden />
            {labels.loading}
          </span>
        ) : <button type="button" className="btn-ghost" onClick={load}>{labels.more}</button>
      ) : null}
    </div>
  );
}
