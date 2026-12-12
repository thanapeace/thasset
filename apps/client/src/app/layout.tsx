import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { ToastProvider } from "@/components/Toast";
import { LocaleProvider } from "@/i18n/client";
import { defineMessages } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { PALETTE_COOKIE, THEME_COOKIE, THEME_SCRIPT, parsePalette, parseTheme } from "@/constants/theme";
import "./globals.css";

/**
 * Two fonts per language, each for its own job (see --font-sans / --font-heading in globals.css):
 * - body (paragraphs, tables, forms): Inter for Latin (made for screens, clear figures),
 *   Sarabun for Thai (looped letters, easy to read at small sizes)
 * - headings and headline numbers: Anuphan, Latin and Thai — modern loopless shapes that hold up large
 */
// Self-hosted (src/fonts, from Fontsource, SIL OFL 1.1): builds need no network (next/font/google fetches at
// build time, which can fail on CI). One family per script; the stacks in globals.css put Latin first, so Thai
// letters fall through to the Thai family. adjustFontFallback off: its Arial stand-in would sit between the
// families and could claim Thai glyphs.
const latin = localFont({
  src: [
    { path: "../fonts/inter-latin-400-normal.woff2", weight: "400" },
    { path: "../fonts/inter-latin-500-normal.woff2", weight: "500" },
    { path: "../fonts/inter-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-latin", display: "swap", adjustFontFallback: false,
});
const thai = localFont({
  src: [
    { path: "../fonts/sarabun-thai-400-normal.woff2", weight: "400" },
    { path: "../fonts/sarabun-thai-500-normal.woff2", weight: "500" },
    { path: "../fonts/sarabun-thai-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-thai", display: "swap", adjustFontFallback: false,
});
const heading = localFont({
  src: [
    { path: "../fonts/anuphan-latin-500-normal.woff2", weight: "500" },
    { path: "../fonts/anuphan-latin-600-normal.woff2", weight: "600" },
    { path: "../fonts/anuphan-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-head", display: "swap", adjustFontFallback: false,
});
const headingThai = localFont({
  src: [
    { path: "../fonts/anuphan-thai-500-normal.woff2", weight: "500" },
    { path: "../fonts/anuphan-thai-600-normal.woff2", weight: "600" },
    { path: "../fonts/anuphan-thai-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-head-thai", display: "swap", adjustFontFallback: false,
});

const DESCRIPTION = defineMessages({
  th: { text: "บัญชีรายรับรายจ่าย บัญชีธนาคาร บัตรเครดิต การลงทุน และแผนเกษียณ" },
  en: { text: "Income and expenses, bank accounts, credit cards, investments and retirement planning" },
});

export async function generateMetadata(): Promise<Metadata> {
  return { title: { default: "thasset", template: "%s · thasset" }, description: (await getMessages(DESCRIPTION)).text };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [jar, locale] = await Promise.all([cookies(), getLocale()]);
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const palette = parsePalette(jar.get(PALETTE_COOKIE)?.value);
  return (
    // data-theme is final for light/dark; for "system" THEME_SCRIPT fills it in before paint.
    <html
      lang={locale}
      className={`${latin.variable} ${thai.variable} ${heading.variable} ${headingThai.variable}`}
      data-palette={palette}
      data-theme-pref={theme}
      data-theme={theme === "system" ? undefined : theme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <LocaleProvider locale={locale}><ToastProvider>{children}</ToastProvider></LocaleProvider>
      </body>
    </html>
  );
}
