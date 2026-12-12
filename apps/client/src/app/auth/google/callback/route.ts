import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { LoginResponse } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { googleRedirectUri, OAUTH_COOKIE } from "@/libs/oauth";
import { sessionCookie } from "@/libs/session";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Step 2: Google sends the browser back with ?code&state; the API swaps the code and signs in. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const fail = (e = "google") => {
    const res = NextResponse.redirect(new URL(`${PATHS.LOGIN}?e=${e}`, req.url), 303);
    res.cookies.delete({ name: OAUTH_COOKIE, path: PATHS.GOOGLE });
    return res;
  };
  let saved: { state?: string; nonce?: string; verifier?: string } = {};
  try {
    saved = JSON.parse((await cookies()).get(OAUTH_COOKIE)?.value ?? "{}");
  } catch {
    return fail();
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (url.searchParams.get("error") || !code || !saved.state || !saved.nonce || !saved.verifier || !same(state, saved.state)) return fail();

  let session: LoginResponse;
  try {
    // with a session cookie the API links Google to that account (a guest keeps their data)
    session = await api.post<LoginResponse>(API.AUTH.GOOGLE, {
      code, redirectUri: await googleRedirectUri(), codeVerifier: saved.verifier, nonce: saved.nonce,
    }, { optional: true });
  } catch (e) {
    return fail((e as { status?: number }).status === 409 ? "google_linked" : "google");
  }
  const res = NextResponse.redirect(new URL(PATHS.HOME, req.url), 303);
  res.cookies.set(await sessionCookie(session));
  res.cookies.delete({ name: OAUTH_COOKIE, path: PATHS.GOOGLE });
  return res;
}
