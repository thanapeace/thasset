"use server";

import { revalidatePath } from "next/cache";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { formBody, guard, type ActionState } from "@/libs/action";
import { retirementMessages } from "@/containers/retirement/messages";
import { getMessages } from "@/i18n/server";

export async function savePlan(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await api.put(API.RETIREMENT.PLAN, formBody(fd));
    revalidatePath("/", "layout");
    return (await getMessages(retirementMessages)).plan.saved;
  });
}
