import { NextResponse } from "next/server";
import { PATHS } from "@/constants/path";
import { SESSION_COOKIE } from "@/constants/session";
import { guestOnly } from "@/libs/mode";

export async function POST(req: Request) {
  // guest-only: there is nothing to sign back in to, so keep the guest's session
  if (guestOnly()) return NextResponse.redirect(new URL(PATHS.HOME, req.url), 303);
  const res = NextResponse.redirect(new URL(PATHS.LOGIN, req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
