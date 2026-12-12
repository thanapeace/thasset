"use client";

import { useState } from "react";
import type { Me } from "@thasset/shared";
import { shell } from "@/components/messages";
import { useMessages } from "@/i18n/client";
import { Icon } from "@/components/Icon";
import { LanguageToggle } from "@/components/LanguageSwitch";
import { Nav } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SIDEBAR_COOKIE } from "@/constants/session";
import type { Palette, ThemePref } from "@/constants/theme";

/**
 * App shell navigation. Mobile: sticky top bar. Desktop: full-height left sidebar that
 * collapses to an icon rail; the choice is kept in a cookie so the server renders it right.
 */
export function Sidebar({
  me,
  guestOnly = false,
  canSignUp = true,
  initialCollapsed,
  initialTheme,
  initialPalette,
}: {
  me: Me;
  /** no accounts on this server: no sign-up / sign-out */
  guestOnly?: boolean;
  /** visitors may create an account (off in guest-only and admin-only-login modes) */
  canSignUp?: boolean;
  initialCollapsed: boolean;
  initialTheme: ThemePref;
  initialPalette: Palette;
}) {
  const t = useMessages(shell);
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <aside
      className={`mobile-bar sticky top-0 z-20 lg:z-40 border-b border-line bg-bg/95 px-4 pt-3 pb-2 font-heading backdrop-blur
        lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0 lg:bg-surface lg:px-3 lg:py-5 lg:backdrop-blur-none
        lg:transition-[width] lg:duration-200 ${collapsed ? "lg:w-[88px]" : "lg:w-64"}`}
    >
      <div
        className={`mb-2 flex items-center gap-2 px-3 lg:mb-6 lg:px-1 ${collapsed ? "lg:flex-col lg:px-0" : ""}`}
      >
        <span
          className={`flex min-w-0 items-baseline gap-2 whitespace-nowrap lg:flex-col lg:gap-0 ${collapsed ? "lg:hidden" : ""}`}
        >
          <span className="text-wordmark text-xl leading-tight font-semibold tracking-brand">
            THAsseT
          </span>
          <span className="hint">{t.tagline}</span>
        </span>
        {collapsed ? (
          <span
            aria-hidden
            className="text-wordmark hidden w-full text-center text-2xl leading-none font-semibold lg:block"
          >
            T
          </span>
        ) : null}
        <span
          className={`flex shrink-0 items-center gap-0.5 ${collapsed ? "lg:flex-col" : "ml-auto"}`}
        >
          <AccountBadge me={me} collapsed={collapsed} guestOnly={guestOnly} className={collapsed ? "lg:hidden" : "lg:mr-4"} />
          {/* phones: in the header; desktop: the slider at the bottom of the sidebar */}
          <LanguageToggle className="lg:hidden" />
          {/* phones: in the header; desktop: at the bottom of the sidebar */}
          <ThemeToggle initialMode={initialTheme} initialPalette={initialPalette} className="lg:hidden" />
        </span>
      </div>
      {/* collapse / expand: a small round button sitting on the sidebar's right edge (desktop) */}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? t.expand : t.collapse}
        title={collapsed ? t.expand : t.collapse}
        className="absolute top-6 -right-5 z-30 grid size-10 place-items-center rounded-full bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_50%,var(--surface)),color-mix(in_oklab,var(--secondary)_60%,var(--surface)))] text-white shadow-sm ring-4 ring-bg transition hover:scale-105 hover:bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_80%,var(--surface)),color-mix(in_oklab,var(--secondary)_85%,var(--surface)))] focus-visible:ring-primary focus-visible:outline-none max-lg:hidden"
      >
        <Icon name={collapsed ? "sidebarOpen" : "sidebarClose"} className="size-5 stroke-[2.75]" />
      </button>
      <Nav me={me} collapsed={collapsed} guestOnly={guestOnly} canSignUp={canSignUp} footer={<ThemeToggle initialMode={initialTheme} initialPalette={initialPalette} up />} />
    </aside>
  );
}

/** Who is signed in: a status tag (admin / guest; none for members) and a round avatar beside the logo
 *  (the name's first letter, "G" for guests). Sign-out / sign-up stay at the bottom. */
function AccountBadge({ me, collapsed, guestOnly, className = "" }: { me: Me; collapsed: boolean; guestOnly: boolean; className?: string }) {
  const t = useMessages(shell);
  const name = me.isGuest ? t.guest : (me.displayName ?? "");
  const label = me.isAdmin ? `${name} · ${t.admin}` : name;
  // a letter, never an icon: the name's first letter, "G" for guests
  const initial = me.isGuest ? "G" : ((me.displayName ?? "").trim()[0] ?? "?").toUpperCase();
  const tag = me.isAdmin
    ? { text: t.tagAdmin, cls: "[background-image:var(--gradient-wordmark)] text-white ring-transparent shadow-sm" }
    : me.isGuest && !guestOnly // guest-only: everyone is a guest, so the tag says nothing
      ? { text: t.tagGuest, cls: "bg-surface-2 text-ink-3 ring-line" }
      : null;
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      {tag ? (
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs leading-5 font-semibold whitespace-nowrap ring-1 max-sm:hidden ${tag.cls} ${collapsed ? "lg:hidden" : ""}`}>
          {tag.text}
        </span>
      ) : null}
    </span>
  );
}
