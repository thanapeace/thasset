import { NextResponse } from "next/server";
import type { LoginResponse } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { sessionCookie } from "@/libs/session";

export const dynamic = "force-dynamic";

/** First visit without a session: create a guest account and continue. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = url.searchParams.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : PATHS.HOME;
  const res = NextResponse.redirect(new URL(target, req.url), 303);
  res.cookies.set(await sessionCookie(await api.post<LoginResponse>(API.AUTH.GUEST, {}, { public: true })));
  return res;
}
