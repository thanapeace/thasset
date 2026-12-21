"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** away at least this long before coming back reloads the page's data */
const AWAY_MS = 15_000;

/**
 * A page left open in another tab (or an installed app in the background) keeps the data it loaded:
 * a category added elsewhere wouldn't be offered here. Coming back after a while re-fetches the
 * page's server data (form input in progress is kept).
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt = 0;
    const onChange = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
