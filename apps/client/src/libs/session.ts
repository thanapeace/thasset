import "server-only";
import { headers } from "next/headers";
import type { LoginResponse } from "@thasset/shared";
import { SESSION_COOKIE } from "@/constants/session";

/** Secure cookie when the browser is on HTTPS (directly or behind a proxy); COOKIE_SECURE overrides. */
export async function isHttps(): Promise<boolean> {
  if (process.env.COOKIE_SECURE) return process.env.COOKIE_SECURE === "true";
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto ? proto === "https" : (h.get("origin") ?? "").startsWith("https://");
}

/** Cookie settings for a session token from the API (httpOnly: the token never reaches page JS). */
export async function sessionCookie(s: LoginResponse) {
  return { name: SESSION_COOKIE, value: s.token, httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: s.maxAge, secure: await isHttps() };
}
