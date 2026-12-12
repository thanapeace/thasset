import { NextResponse } from "next/server";
import type { AuthProviders } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { googleRedirectUri, OAUTH_COOKIE, OAUTH_MAX_AGE, pkceChallenge, randomToken } from "@/libs/oauth";
import { isHttps } from "@/libs/session";
import { guestOnly } from "@/libs/mode";

export const dynamic = "force-dynamic";

/** Step 1: send the browser to Google's consent screen (state + nonce + PKCE). */
export async function GET(req: Request) {
  if (guestOnly()) return NextResponse.redirect(new URL(PATHS.HOME, req.url), 303);
  const { googleClientId } = await api.get<AuthProviders>(API.AUTH.PROVIDERS, { public: true });
  if (!googleClientId) return NextResponse.redirect(new URL(`${PATHS.LOGIN}?e=google_off`, req.url), 303);
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: await googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: pkceChallenge(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(url, 303);
  res.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, nonce, verifier }), {
    httpOnly: true, sameSite: "lax", secure: await isHttps(), path: PATHS.GOOGLE, maxAge: OAUTH_MAX_AGE,
  });
  return res;
}
