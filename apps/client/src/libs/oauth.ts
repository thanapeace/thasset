import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { PATHS } from "@/constants/path";

/** Short-lived cookie holding state / nonce / PKCE verifier between the redirect and the callback. */
export const OAUTH_COOKIE = "thasset_oauth";
export const OAUTH_MAX_AGE = 600;

const b64url = (buf: Buffer) => buf.toString("base64url");
export const randomToken = () => b64url(randomBytes(32));
export const pkceChallenge = (verifier: string) => b64url(createHash("sha256").update(verifier).digest());

/** Public origin of this site as the browser sees it (behind a proxy too); APP_URL overrides. */
export async function publicOrigin(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host") || "localhost:3100";
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The redirect URI to register in Google Cloud Console. */
export async function googleRedirectUri(): Promise<string> {
  return `${await publicOrigin()}${PATHS.GOOGLE_CALLBACK}`;
}
