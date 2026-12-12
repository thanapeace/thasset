import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { type Locale, LOCALE_COOKIE, localeFromHeader, type Messages, parseLocale } from "./index";

/** The visitor's language: their choice (cookie), else what the browser asks for, else Thai. */
export const getLocale = cache(async (): Promise<Locale> => {
  const chosen = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return chosen ?? localeFromHeader((await headers()).get("accept-language"));
});

export async function getMessages<T>(m: Messages<T>): Promise<T> {
  return m[await getLocale()];
}
