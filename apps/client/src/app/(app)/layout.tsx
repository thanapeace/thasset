import { cookies } from "next/headers";
import type { ExchangeRateBoard, Me } from "@thasset/shared";
import { RefreshOnReturn } from "@/components/RefreshOnReturn";
import { DisplayCurrencyProvider, type DisplayCurrencyValue } from "@/components/DisplayMoney";
import { Sidebar } from "@/components/Sidebar";
import { API } from "@/constants/api";
import { CURRENCY_COOKIE, UNIT_COOKIE, parseCurrency, parseUnitStyle } from "@/constants/currency";
import { SIDEBAR_COOKIE } from "@/constants/session";
import { PALETTE_COOKIE, THEME_COOKIE, parsePalette, parseTheme } from "@/constants/theme";
import { api } from "@/libs/api";
import { canSignUp, guestOnly } from "@/libs/mode";

/** Signed-in app shell. With no session the API call sends the visitor to /start (guest account). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, jar] = await Promise.all([api.get<Me>(API.AUTH.ME), cookies()]);
  const currency = parseCurrency(jar.get(CURRENCY_COOKIE)?.value);
  const display: DisplayCurrencyValue = { currency, unit: parseUnitStyle(jar.get(UNIT_COOKIE)?.value), rate: 1, rateDate: null };
  if (currency !== "THB") {
    // latest BOT mid rate (THB per unit); without one the cards stay in baht
    const fx = await api.get<ExchangeRateBoard>(API.RATES.FX).catch(() => null);
    display.rate = fx?.rows.find((r) => r.currency === currency)?.mid ?? null;
    display.rateDate = fx?.date ?? null;
  }
  return (
    <DisplayCurrencyProvider value={display}>
      <RefreshOnReturn />
      <div className="lg:flex">
        <Sidebar
          me={me}
          guestOnly={guestOnly()}
          canSignUp={canSignUp()}
          initialCollapsed={jar.get(SIDEBAR_COOKIE)?.value === "1"}
          initialTheme={parseTheme(jar.get(THEME_COOKIE)?.value)}
          initialPalette={parsePalette(jar.get(PALETTE_COOKIE)?.value)}
        />
        <main className="min-w-0 flex-1 px-6 pt-4 pb-10 md:px-10 md:py-10 xl:px-12 xl:py-10">
          <div className="mx-auto">{children}</div>
        </main>
      </div>
    </DisplayCurrencyProvider>
  );
}
