import { common } from "@/i18n";
import { getMessages } from "@/i18n/server";
import { ApiError } from "@/libs/api";

/** Result shown by <ActionForm>. */
export type ActionState = { ok?: boolean; error?: string; message?: string };

/** The record id carried in a form's hidden "id" input, or null. */
export function formId(fd: FormData, k = "id"): number | null {
  const n = Number(String(fd.get(k) ?? "").trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** FormData -> JSON body for the API (drops "id" and Next's $ACTION_* fields). Validation lives in the API. */
export function formBody(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (k === "id" || k.startsWith("$ACTION") || typeof v !== "string") continue;
    out[k] = v;
  }
  return out;
}

/** Run an action body: API errors -> message for the form; redirects propagate. */
export async function guard(fn: () => Promise<string | void>): Promise<ActionState> {
  const t = await getMessages(common);
  try {
    const message = await fn();
    return { ok: true, message: message || t.saved };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect()/notFound()
    console.error(e);
    return { error: (e as Error).message || t.error };
  }
}
