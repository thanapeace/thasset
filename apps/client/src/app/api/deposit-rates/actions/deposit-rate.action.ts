"use server";

import { revalidatePath } from "next/cache";
import type { JobResult, RateImportResult } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { formId, guard, type ActionState } from "@/libs/action";
import { rateImportMessages } from "@/containers/deposit-rates/RateImport/messages";
import { getMessages } from "@/i18n/server";

export async function deleteRate(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.RATES.BY_ID(id));
  revalidatePath(PATHS.DEPOSIT_RATES);
}

const MAX_FILE = 1024 * 1024;

/** "line 31 (reason)" for a few; counts per reason for many (the BOT export skips dozens). */
function skippedSummary(list: RateImportResult["skipped"], reason: Record<string, string>): string {
  if (list.length <= 5) return list.map((s) => `${s.line} (${reason[s.reason]})`).join(", ");
  const counts = new Map<string, number>();
  for (const s of list) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${reason[k]} ${n}`).join(", ");
}

/** Admin: upload a comparison table (CSV, or the BOT export .xlsx) → shared rates. */
export async function importRateTable(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(rateImportMessages);
  return guard(async () => {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error(t.noFile);
    if (file.size > MAX_FILE) throw new Error(t.tooBig);
    const replace = fd.get("replace") === "true";
    const isXlsx = /\.xlsx$/i.test(file.name) || file.type.includes("spreadsheetml");
    const body = isXlsx
      ? { xlsx: Buffer.from(await file.arrayBuffer()).toString("base64"), replace }
      : { csv: await file.text(), replace };
    const r = await api.post<RateImportResult>(API.RATES.IMPORT, body);
    revalidatePath(PATHS.DEPOSIT_RATES);
    return t.done(r.saved, r.removed)
      + (r.newInstitutions.length ? t.added(r.newInstitutions.join(", ")) : "")
      + (r.skipped.length ? t.skipped(skippedSummary(r.skipped, t.reason)) : "");
  });
}

export async function refreshExchangeRates(_: ActionState): Promise<ActionState> {
  return guard(async () => {
    const r = await api.post<JobResult>(API.RATES.FX_REFRESH);
    revalidatePath(PATHS.DEPOSIT_RATES);
    revalidatePath(PATHS.INVESTMENTS);
    if (!r.ok) throw new Error(r.message);
    return r.message;
  });
}
