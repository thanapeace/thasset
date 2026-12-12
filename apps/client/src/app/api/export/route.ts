import { API } from "@/constants/api";
import { api } from "@/libs/api";

export const dynamic = "force-dynamic";

/** Full JSON backup, proxied from the API with the user's session. */
export async function GET() {
  const data = await api.get<Record<string, unknown>>(API.EXPORT);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="thasset-backup-${stamp}.json"` },
  });
}
