"use client";

import { createContext, useContext } from "react";
import { DEFAULT_LOCALE, type Locale, type Messages } from "./index";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Set once in the root layout from the server's getLocale(). */
export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useMessages<T>(m: Messages<T>): T {
  return m[useLocale()];
}
