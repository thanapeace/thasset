"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { creditCardsMessages } from "@/containers/credit-cards/messages";
import { getMessages } from "@/i18n/server";

export async function saveCard(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = formId(fd);
    if (id) await api.put(API.CARDS.BY_ID(id), formBody(fd));
    else await api.post(API.CARDS.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    const t = await getMessages(creditCardsMessages);
    return id ? t.action.updated : t.action.added;
  });
}

export async function toggleArchiveCard(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.patch(API.CARDS.TOGGLE_ARCHIVE(id));
  revalidatePath("/", "layout");
}

export async function deleteCard(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.CARDS.BY_ID(id));
  revalidatePath("/", "layout");
}

/** "Paid" on a closed statement: status only · no transaction, the card's balance owed is unchanged. */
export async function markStatementPaid(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.patch(API.CARDS.STATEMENT_PAID(id), { statementDate: String(fd.get("statementDate") ?? "") || null });
  revalidatePath("/", "layout");
}
