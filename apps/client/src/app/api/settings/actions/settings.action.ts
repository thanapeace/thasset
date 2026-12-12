"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { settingsMessages } from "@/containers/settings/messages";
import { getMessages } from "@/i18n/server";
import type { PriceSheetStatus } from "@thasset/shared";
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
