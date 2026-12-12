"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Me } from "@thasset/shared";
import { shell } from "@/components/messages";
import { useMessages } from "@/i18n/client";
import { Icon, type IconName } from "@/components/Icon";
import { LanguageSlider, LanguageToggle } from "@/components/LanguageSwitch";
import { PATHS } from "@/constants/path";

const LINKS: { href: string; label: keyof (typeof shell)["th"]["nav"]; icon: IconName }[] = [
  { href: PATHS.HOME, label: "home", icon: "home" },
  { href: PATHS.TRANSACTIONS, label: "transactions", icon: "transactions" },
  { href: PATHS.ACCOUNTS, label: "accounts", icon: "bank" },
  { href: PATHS.CREDIT_CARDS, label: "creditCards", icon: "card" },
  { href: PATHS.LOANS, label: "loans", icon: "loans" },
  { href: PATHS.INSURANCE, label: "insurance", icon: "insurance" },
  { href: PATHS.INVESTMENTS, label: "investments", icon: "investments" },
  { href: PATHS.DEPOSIT_RATES, label: "depositRates", icon: "rates" },
  { href: PATHS.RETIREMENT, label: "retirement", icon: "retirement" },
  { href: PATHS.TAX, label: "tax", icon: "tax" },
  { href: PATHS.SETTINGS, label: "settings", icon: "settings" },
];

/**
 * Page links. Mobile: horizontal scroller with labels. Desktop: vertical list;
 * `collapsed` shrinks it to icons only (label kept for screen readers + tooltip).
 */
/** `footer`: controls shown at the bottom of the desktop sidebar (theme), beside the language switch. */
export function Nav({ me, collapsed = false, guestOnly = false, canSignUp = true, footer }: { me: Me; collapsed?: boolean; guestOnly?: boolean; canSignUp?: boolean; footer?: React.ReactNode }) {
  const path = usePathname();
  const t = useMessages(shell);
  const navRef = useRef<HTMLElement>(null);
  // phones: the menu scrolls sideways, so bring the current page's tab into view
  useEffect(() => {
    if (!window.matchMedia("(width < 48rem)").matches) return;
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [path]);
  const label = collapsed ? "lg:sr-only" : "";
  const item = `group relative flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition lg:py-2.5 lg:text-base ${collapsed ? "lg:mx-auto lg:size-10 lg:justify-center lg:p-0" : ""}`;
  /** collapsed sidebar: the label as a tooltip to the right of the icon, on hover or keyboard focus */
  const tip = (text: string) =>
    collapsed ? (
      <span aria-hidden
        className="pointer-events-none absolute top-1/2 left-full z-40 ml-3 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium whitespace-nowrap text-ink shadow-md lg:group-hover:block lg:group-focus-visible:block">
        {text}
      </span>
    ) : null;
  return (
    <nav ref={navRef} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-0">
      {LINKS.map((l) => {
        const active = l.href === PATHS.HOME ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`${item} ${active ? "bg-brand font-medium shadow-sm [&_svg]:text-sand" : "text-ink-2 hover:bg-surface-2 hover:text-ink [&_svg]:text-secondary"}`}
          >
            <Icon name={l.icon} className="hidden size-5 lg:block" />
            <span className={label}>{t.nav[l.label]}</span>
            {tip(t.nav[l.label])}
          </Link>
        );
      })}
      {/* account: guests are nudged to register (logging out would lose their data) */}
      <div className="flex gap-1 lg:mt-auto lg:flex-col lg:border-t lg:border-line lg:pt-3">
        {/* language (desktop): a slider, or a one-tap button when the sidebar is icons only */}
        <div className={`mb-2 items-center gap-2 max-lg:hidden lg:flex ${collapsed ? "lg:flex-col" : "justify-between px-1"}`}>
          {collapsed ? <LanguageToggle /> : <LanguageSlider />}
          {footer}
        </div>
        {/* guests: sign up (when allowed); signed-in users: sign out (none in guest-only mode) */}
        {me.isGuest ? (!canSignUp ? null : (
          <Link href={PATHS.REGISTER} className={`${item} bg-brand shadow-sm`}>
            <Icon name="user" className="hidden size-5 lg:block" />
            <span className={label}>{t.register}</span>
            {tip(t.register)}
          </Link>
        )) : guestOnly ? null : (
          <form action={PATHS.LOGOUT} method="post">
            <button className={`${item} w-full bg-surface-2 text-ink hover:bg-[color-mix(in_oklab,var(--ink)_8%,var(--surface-2))] [&_svg]:text-secondary`}>
              <Icon name="logout" className="hidden size-5 lg:block" />
              <span className={label}>{t.logout}</span>
              {tip(t.logout)}
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
