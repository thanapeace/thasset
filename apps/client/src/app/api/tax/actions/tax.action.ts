"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { taxMessages } from "@/containers/tax/messages";
import { getMessages } from "@/i18n/server";
import { formBody, guard, type ActionState } from "@/libs/action";
import { api } from "@/libs/api";

export async function saveTax(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(taxMessages);
  return guard(async () => {
    await api.put(API.TAX, formBody(fd));
    revalidatePath("/", "layout");
    return t.saved;
  });
}

export async function resetTax(fd: FormData) {
  const year = String(fd.get("year") ?? "");
  await api.delete(year ? `${API.TAX}?year=${encodeURIComponent(year)}` : API.TAX);
  revalidatePath("/", "layout");
}
