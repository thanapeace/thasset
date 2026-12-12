"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { loansMessages } from "@/containers/loans/messages";
import { getMessages } from "@/i18n/server";

export async function saveLoan(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = formId(fd);
    if (id) await api.put(API.LOANS.BY_ID(id), formBody(fd));
    else await api.post(API.LOANS.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    const t = await getMessages(loansMessages);
    return id ? t.action.updated : t.action.added;
  });
}

export async function deleteLoan(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.LOANS.BY_ID(id));
  revalidatePath("/", "layout");
}
