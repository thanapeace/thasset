"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { accountsMessages } from "@/containers/accounts/messages";
import { getMessages } from "@/i18n/server";

export async function saveAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = formId(fd);
    if (id) await api.put(API.ACCOUNTS.BY_ID(id), formBody(fd));
    else await api.post(API.ACCOUNTS.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    const t = await getMessages(accountsMessages);
    return id ? t.action.updated : t.action.added;
  });
}

export async function toggleArchiveAccount(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.patch(API.ACCOUNTS.TOGGLE_ARCHIVE(id));
  revalidatePath("/", "layout");
}

export async function deleteAccount(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.ACCOUNTS.BY_ID(id));
  revalidatePath("/", "layout");
}
