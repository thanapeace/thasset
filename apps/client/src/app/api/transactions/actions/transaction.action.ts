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
    // a new income / expense / transfer marked "every month" becomes a monthly schedule (posted when due)
    const kind = fd.get("kind");
    if (!id && kind !== "card_payment" && kind !== "invest" && fd.get("repeat") === "on") {
      const source = String(fd.get("source") ?? "");
      if (!source.startsWith("a:") && !(kind === "expense" && source.startsWith("c:"))) throw new Error(t.repeatNeedsAccount);
      await api.post(API.RECURRING.ROOT, formBody(fd));
      revalidatePath("/", "layout");
      return t.repeatSaved;
    }
    if (id) await api.put(API.TRANSACTIONS.BY_ID(id), formBody(fd));
    else await api.post(API.TRANSACTIONS.ROOT, formBody(fd));
    revalidatePath("/", "layout");
    return id ? t.updated : t.saved;
  });
}

/** Edit a monthly schedule (changes apply to transfers not yet posted). */
export async function saveRecurring(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = (await getMessages(transactionsMessages)).action;
  return guard(async () => {
    const id = formId(fd);
    if (!id) throw new Error(t.repeatMissing);
    await api.put(API.RECURRING.BY_ID(id), formBody(fd));
    revalidatePath("/", "layout");
    return t.repeatUpdated;
  });
}

/** Stop a monthly schedule; what it already posted stays. */
export async function deleteRecurring(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.RECURRING.BY_ID(id));
  revalidatePath("/", "layout");
}

export async function deleteTransaction(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.TRANSACTIONS.BY_ID(id));
  revalidatePath("/", "layout");
}
