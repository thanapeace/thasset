"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { insuranceMessages } from "@/containers/insurance/messages";
import { getMessages } from "@/i18n/server";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { api } from "@/libs/api";

export async function savePolicy(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = formId(fd);
    if (id) await api.put(API.INSURANCE.BY_ID(id), formBody(fd));
    else await api.post(API.INSURANCE.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    const t = await getMessages(insuranceMessages);
    return id ? t.action.updated : t.action.added;
  });
}

export async function deletePolicy(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.INSURANCE.BY_ID(id));
  revalidatePath("/", "layout");
}
