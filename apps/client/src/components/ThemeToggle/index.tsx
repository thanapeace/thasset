"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useDisplayCurrency } from "@/components/DisplayMoney";
import { Icon, type IconName } from "@/components/Icon";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { shell } from "@/components/messages";
import { CURRENCY_COOKIE, CURRENCY_NAME_TH, DISPLAY_CURRENCIES, UNIT_COOKIE, UNIT_STYLES, type UnitStyle } from "@/constants/currency";
import { PALETTE_COOKIE, PALETTES, THEME_COOKIE, THEMES, type Palette, type ThemePref } from "@/constants/theme";
import { useLocale, useMessages } from "@/i18n/client";

const MODE_ICON: Record<ThemePref, IconName> = { light: "sun", dark: "moon", system: "monitor" };
const SWATCH = ["--p-primary", "--p-secondary", "--p-highlight", "--p-bg"] as const;

function saveCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Theme picker: palette (Terra / Flora / Aqua) + mode (light / dark / system).
 * Both live as attributes on <html> and in cookies, so the server renders the same theme.
 */
/** `up`: the panel opens above the button (sidebar footer) instead of below it. */
export function ThemeToggle({ initialMode, initialPalette, up = false, className = "" }: { initialMode: ThemePref; initialPalette: Palette; up?: boolean; className?: string }) {
  const t = useMessages(shell);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(initialMode);
  const [palette, setPalette] = useState(initialPalette);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function pickMode(next: ThemePref) {
    setMode(next);
    const d = document.documentElement;
    d.dataset.themePref = next;
    d.dataset.theme = next === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : next;
    saveCookie(THEME_COOKIE, next);
  }

  function pickPalette(next: Palette) {
    setPalette(next);
    document.documentElement.dataset.palette = next;
    saveCookie(PALETTE_COOKIE, next);
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" aria-label={t.appearance} title={t.appearance} className="icon-btn">
        <Icon name={MODE_ICON[mode]} />
      </button>
      {open ? (
        <div role="dialog" aria-label={t.appearance} className={`popover right-0 md:right-auto md:left-0 ${up ? "top-auto bottom-full mt-0 mb-2" : ""}`}>
          <p className="label">{t.theme}</p>
          <div className="grid gap-1">
            {PALETTES.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => pickPalette(p.key)}
                aria-pressed={palette === p.key}
                className="menu-item aria-pressed:bg-surface-2 aria-pressed:font-medium"
              >
                <span data-palette={p.key} className="flex overflow-hidden rounded-md border border-line">
                  {SWATCH.map((v) => (
                    <span key={v} className="size-4" style={{ background: `var(${v})` }} />
                  ))}
                </span>
                <span className="flex flex-col text-left leading-tight">
                  <span>{p.name}</span>
                  <span className="hint">{p.note}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="label mt-3">{t.mode}</p>
          <div className="grid grid-cols-3 gap-1">
            {THEMES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => pickMode(m)}
                aria-pressed={mode === m}
                className="menu-item flex-col gap-1 py-2 text-xs aria-pressed:bg-surface-2 aria-pressed:font-medium"
              >
                <Icon name={MODE_ICON[m]} />
                {t.modes[m]}
              </button>
            ))}
          </div>
          <p className="label mt-3">{t.language}</p>
          <LanguageSwitch />
          <MoneyPicker />
        </div>
      ) : null}
    </div>
  );
}

/** Currency + unit style for summary figures; saved in cookies, then the page re-renders on the server. */
function MoneyPicker() {
  const t = useMessages(shell);
  const router = useRouter();
  const [pending, start] = useTransition();
  const locale = useLocale();
  const { currency, unit } = useDisplayCurrency();
  const save = (name: string, value: string) => {
    saveCookie(name, value);
    start(() => router.refresh());
  };
  // the unit buttons preview the chosen currency: ฿ / $ · บาท / ดอลลาร์ · THB / USD
  const label = (u: UnitStyle) =>
    u === "code" ? currency
    : u === "symbol" ? new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency
    : u === "name" && locale === "th" ? CURRENCY_NAME_TH[currency]
    : t.units[u];
  return (
    <div aria-busy={pending}>
      <p className="label mt-3">{t.money}</p>
      <label className="sr-only" htmlFor="display-currency">{t.currency}</label>
      <select id="display-currency" className="input" value={currency} disabled={pending} onChange={(e) => save(CURRENCY_COOKIE, e.target.value)}>
        {DISPLAY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <div className="mt-1 grid grid-cols-4 gap-1" role="group" aria-label={t.unitStyle}>
        {UNIT_STYLES.map((u) => (
          <button key={u} type="button" disabled={pending} onClick={() => save(UNIT_COOKIE, u)} aria-pressed={unit === u}
            className="menu-item justify-center px-1 py-1.5 text-xs aria-pressed:bg-surface-2 aria-pressed:font-medium">
            {label(u)}
          </button>
        ))}
      </div>
      {currency !== "THB" ? <p className="mt-1 hint">{t.moneyHint}</p> : null}
    </div>
  );
}
