"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { settingsMessages } from "@/containers/settings/messages";
import { getMessages } from "@/i18n/server";
import type { PriceSheetStatus, SourceCheck } from "@thasset/shared";
import { priceSheetMessages } from "@/containers/settings/PriceSheet/messages";

export async function deleteInstitution(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.INSTITUTIONS.BY_ID(id));
  revalidatePath("/", "layout");
}

export async function addCategory(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(settingsMessages)).action;
  return guard(async () => {
    await api.post(API.CATEGORIES.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    return t.categoryAdded;
  });
}

export async function toggleCategory(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.patch(API.CATEGORIES.TOGGLE_ARCHIVE(id));
  revalidatePath("/", "layout");
}

export async function saveIntegrations(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(settingsMessages)).action;
  return guard(async () => {
    await api.put(API.SETTINGS.INTEGRATIONS, formBody(fd));
    revalidatePath("/", "layout");
    return t.keysSaved;
  });
}

export async function removeIntegration(fd: FormData) {
  const key = String(fd.get("key") ?? "");
  if (!key) return;
  await api.delete(API.SETTINGS.INTEGRATION(key));
  revalidatePath("/", "layout");
}

/** Who the server says it is to the US SEC; blank removes it. */
export async function saveEdgarContact(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(settingsMessages)).edgar;
  return guard(async () => {
    await api.put(API.SETTINGS.EDGAR_CONTACT, { contact: String(fd.get("contact") ?? "") });
    revalidatePath("/", "layout");
    return t.saved;
  });
}

/** Try SEC and Yahoo from the server; each result is also kept in the update history. */
export async function testEdgar(_: ActionState): Promise<ActionState> {
  const t = (await getMessages(settingsMessages)).edgar;
  return guard(async () => {
    const r = await api.post<SourceCheck>(API.SETTINGS.EDGAR_TEST);
    revalidatePath("/", "layout");
    if (!r.ok) throw new Error(r.message);
    return t.testOk;
  });
}

/** Save the user's Google Sheets link (the API checks it reads). */
export async function savePriceSheet(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(priceSheetMessages);
  return guard(async () => {
    const s = await api.put<PriceSheetStatus>(API.SETTINGS.PRICE_SHEET, { url: String(fd.get("url") ?? "") });
    revalidatePath("/", "layout");
    return t.saved(s.found ?? 0);
  });
}

/** Checked holdings take prices from the sheet; unchecked ones go back to Google Finance. */
export async function savePriceSheetHoldings(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(priceSheetMessages);
  return guard(async () => {
    const s = await api.put<PriceSheetStatus>(API.SETTINGS.PRICE_SHEET_HOLDINGS, { ids: fd.getAll("ids").map(Number) });
    revalidatePath("/", "layout");
    return t.pickedSaved(s.holdings);
  });
}

export async function removePriceSheet() {
  await api.delete(API.SETTINGS.PRICE_SHEET);
  revalidatePath("/", "layout");
}

/** Restore a backup downloaded from Settings (the JSON from /export). Replaces this user's data. */
const MAX_BACKUP = 4 * 1024 * 1024;
export async function importBackup(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(settingsMessages)).backup;
  return guard(async () => {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error(t.noFile);
    if (file.size > MAX_BACKUP) throw new Error(t.tooBig);
    if (fd.get("confirm") !== "on") throw new Error(t.confirmNeeded);
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error(t.notJson);
    }
    const r = await api.post<{ counts: Record<string, number>; skipped: number }>(API.IMPORT, data);
    revalidatePath("/", "layout");
    return t.done(r.counts.accounts ?? 0, r.counts.transactions ?? 0, r.skipped);
  });
}
