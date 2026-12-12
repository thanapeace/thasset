import "server-only";
import { cookies, headers as requestHeaders } from "next/headers";
import { redirect } from "next/navigation";
import type { ApiResponse } from "@thasset/shared";
import { PATHS } from "@/constants/path";
import { common } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { SESSION_COOKIE } from "@/constants/session";

/**
 * Server-side client for @thasset/api (RSC + server actions only; the browser never talks to the API).
 * Unwraps `{ data }` and sends the session cookie as a Bearer token. On 401: no cookie yet ->
 * /start (creates a guest account), a cookie that no longer works -> /login.
 */
/** The API's base URL. On Vercel it's injected by the client → api service binding (vercel.json; runtime
 *  only, so never call this at build time); docker compose sets http://api:3130; plain dev uses localhost. */
export function apiBaseUrl() {
  return (process.env.API_BASE_URL ?? "http://localhost:3130").replace(/\/$/, "");
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type Options = {
  /** Don't attach the session or redirect on 401 (guest, login). */
  public?: boolean;
  /** Attach the session if there is one, but never redirect (layout, register). */
  optional?: boolean;
};

async function request<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const locale = await getLocale();
  // the API answers (errors, seeded names) in the visitor's language
  const headers: Record<string, string> = { Accept: "application/json", "Accept-Language": locale };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = opts.public ? undefined : (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) headers.Authorization = `Bearer ${token}`;
  // the visitor's address, so the API's rate limits are per person (it trusts this only from local/private hosts)
  const incoming = await requestHeaders();
  const ip = incoming.get("x-forwarded-for") ?? incoming.get("x-real-ip");
  if (ip) headers["X-Forwarded-For"] = ip;
  // API on another host (e.g. Render): it can't trust X-Forwarded-For from us, so send the visitor's
  // address with the shared secret instead
  const secret = process.env.CLIENT_SHARED_SECRET;
  if (secret && ip) {
    headers["X-Client-Secret"] = secret;
    headers["X-Visitor-IP"] = ip.split(",")[0]?.trim() ?? ip;
  }
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000), // price refreshes can take a while
    });
  } catch (e) {
    throw new ApiError(common[locale].apiDown((e as Error).message), 503);
  }
  if (res.status === 401 && !opts.public && !opts.optional) redirect(token && process.env.GUEST_ONLY !== "true" ? `${PATHS.LOGIN}?e=expired` : PATHS.START);
  const json = (await res.json().catch(() => null)) as (ApiResponse<T> & { message?: string | string[] }) | null;
  if (!res.ok) {
    const msg = Array.isArray(json?.message) ? json.message.join(", ") : json?.message;
    throw new ApiError(msg || `API ${method} ${path}: HTTP ${res.status}`, res.status);
  }
  return json?.data as T;
}

export const api = {
  get: <T>(path: string, opts?: Options) => request<T>("GET", path, undefined, opts),
  post: <T>(path: string, body?: unknown, opts?: Options) => request<T>("POST", path, body ?? {}, opts),
  put: <T>(path: string, body?: unknown, opts?: Options) => request<T>("PUT", path, body ?? {}, opts),
  patch: <T>(path: string, body?: unknown, opts?: Options) => request<T>("PATCH", path, body ?? {}, opts),
  delete: <T>(path: string, body?: unknown, opts?: Options) => request<T>("DELETE", path, body, opts),
};
