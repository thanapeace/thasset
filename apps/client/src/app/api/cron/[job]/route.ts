import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { apiBaseUrl } from "@/libs/api";

export const dynamic = "force-dynamic";
// a refresh can take minutes; this is the Hobby plan's maximum
export const maxDuration = 300;

function sameSecret(a: string | null, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Vercel Cron → here → the API's POST /v1/cron/:job (the API is internal, reached through the service binding).
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; the same secret goes on to the API as X-Cron-Secret.
 */
export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!sameSecret(req.headers.get("authorization"), secret ? `Bearer ${secret}` : undefined)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { job } = await params;
  const res = await fetch(`${apiBaseUrl()}/v1/cron/${encodeURIComponent(job)}`, {
    method: "POST",
    headers: { "X-Cron-Secret": secret ?? "", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(290_000),
  }).catch((e: Error) => e);
  if (res instanceof Error) return NextResponse.json({ error: res.message }, { status: 502 });
  const body = await res.json().catch(() => null);
  return NextResponse.json(body, { status: res.status });
}
