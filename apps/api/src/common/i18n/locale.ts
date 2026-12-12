import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";

/**
 * Request-scoped locale. The client sends `Accept-Language: th|en`; `localeMiddleware` runs the
 * rest of the request (guards, pipes, handlers, filters) inside the store, so anything that builds
 * a user-facing message can call `tr("ไทย", "English")`. Outside a request the locale is "th".
 */
export type Locale = "th" | "en";

const store = new AsyncLocalStorage<Locale>();

export function currentLocale(): Locale {
  return store.getStore() ?? "th";
}

/** Pick the message for the current request's locale. */
export function tr(th: string, en: string): string {
  return currentLocale() === "en" ? en : th;
}

/** First Accept-Language tag that starts with "th" or "en" (q-values ignored: the client sends one tag). */
export function parseLocale(header: string | string[] | undefined): Locale {
  const raw = Array.isArray(header) ? header.join(",") : header ?? "";
  for (const part of raw.split(",")) {
    const tag = part.split(";")[0]!.trim().toLowerCase();
    if (tag.startsWith("th")) return "th";
    if (tag.startsWith("en")) return "en";
  }
  return "th";
}

/** Express middleware: register with `app.use` so guards (which run before interceptors) see it too. */
export function localeMiddleware(req: Request, _res: Response, next: NextFunction): void {
  store.run(parseLocale(req.headers["accept-language"]), next);
}
