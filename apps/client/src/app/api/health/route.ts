export const dynamic = "force-dynamic";

/** Client liveness probe (does not depend on the API). */
export function GET() {
  return Response.json({ status: "ok" });
}
