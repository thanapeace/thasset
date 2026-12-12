"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { transactionsMessages } from "@/containers/transactions/messages";
import { getMessages } from "@/i18n/server";

export async function saveTransaction(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(transactionsMessages)).action;
  return guard(async () => {
    const id = formId(fd);
    if (id) await api.put(API.TRANSACTIONS.BY_ID(id), formBody(fd));
    else await api.post(API.TRANSACTIONS.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    return id ? t.updated : t.saved;
  });
}

export async function deleteTransaction(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.TRANSACTIONS.BY_ID(id));
  revalidatePath("/", "layout");
}
