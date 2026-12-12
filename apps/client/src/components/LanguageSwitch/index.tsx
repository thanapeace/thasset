"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { type Locale, LOCALE_COOKIE, LOCALE_NAME, LOCALES } from "@/i18n";
import { useLocale } from "@/i18n/client";

/** Saves the language in a cookie and re-renders the page on the server. */
function useSwitchLocale() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function pick(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    start(() => router.refresh());
  }
  return { pending, pick };
}

/** One-tap toggle: shows the language you'd switch to ("EN" / "ไทย"). */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const { pending, pick } = useSwitchLocale();
  const next: Locale = locale === "th" ? "en" : "th";
  return (
    <button
      type="button"
      lang={next}
      onClick={() => pick(next)}
      disabled={pending}
      aria-label={LOCALE_NAME[next]}
      title={LOCALE_NAME[next]}
      className={`icon-btn text-xs font-semibold ${className}`}
    >
      {next === "en" ? "EN" : "ไทย"}
    </button>
  );
}

/** ไทย | English segmented choice (theme popover, sign-in pages). */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const { pending, pick } = useSwitchLocale();
  return (
    <div className={`grid grid-cols-2 gap-1 ${pending ? "opacity-60" : ""} ${className}`}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          onClick={() => pick(l)}
          aria-pressed={locale === l}
          className="menu-item justify-center py-2 text-sm aria-pressed:bg-surface-2 aria-pressed:font-medium"
        >
          {LOCALE_NAME[l]}
        </button>
      ))}
    </div>
  );
}

/** ไทย ( ●) EN: an on/off switch with a round knob between the two languages (sidebar footer). */
export function LanguageSlider({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const { pending, pick } = useSwitchLocale();
  const en = locale === "en";
  const word = (l: Locale) => (
    <button type="button" lang={l} disabled={pending || locale === l} onClick={() => pick(l)}
      className={`text-sm font-medium transition-colors ${locale === l ? "text-ink" : "text-ink-3 hover:text-ink"}`}>
      {l === "en" ? "EN" : "ไทย"}
    </button>
  );
  return (
    <div className={`flex items-center justify-center gap-3 py-1 ${pending ? "opacity-60" : ""} ${className}`}>
      {word("th")}
      <button type="button" role="switch" aria-checked={en} aria-label="English" disabled={pending}
        onClick={() => pick(en ? "th" : "en")}
        className="relative h-6 w-11 shrink-0 rounded-full bg-brand shadow-inner transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
        {/* the knob: left = ไทย, right = EN */}
        <span aria-hidden
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-out motion-reduce:transition-none ${en ? "translate-x-5" : "translate-x-0"}`} />
      </button>
      {word("en")}
    </div>
  );
}
