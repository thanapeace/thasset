"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { LoginResponse } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { SESSION_COOKIE } from "@/constants/session";
import { guard, type ActionState } from "@/libs/action";
import { authMessages } from "@/containers/auth/messages";
import { getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { sessionCookie } from "@/libs/session";

async function startSession(s: LoginResponse) {
  (await cookies()).set(await sessionCookie(s));
}

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const r = await guard(async () => {
    await startSession(await api.post<LoginResponse>(API.AUTH.LOGIN, { username: field(fd, "username"), password: field(fd, "password") }, { public: true }));
  });
  if (r.error) return r;
  redirect(PATHS.HOME);
}

/** Sign up. A guest's token is sent along, so their data becomes the new account's. */
export async function register(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(authMessages);
  if (field(fd, "password") !== field(fd, "confirm")) return { error: t.mismatch };
  const r = await guard(async () => {
    await startSession(await api.post<LoginResponse>(API.AUTH.REGISTER, { username: field(fd, "username"), password: field(fd, "password") }, { optional: true }));
  });
  if (r.error) return r;
  redirect(PATHS.HOME);
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(authMessages);
  if (field(fd, "password") !== field(fd, "confirm")) return { error: t.newMismatch };
  return guard(async () => {
    await startSession(await api.post<LoginResponse>(API.AUTH.PASSWORD, { current: field(fd, "current"), password: field(fd, "password") }));
    return t.passwordChanged;
  });
}

/** Delete the account and all its data, then sign out. */
export async function deleteAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await getMessages(authMessages);
  if (field(fd, "confirm").trim().toUpperCase() !== t.deleteWord) return { error: t.typeToConfirm };
  const r = await guard(async () => {
    await api.delete(API.AUTH.ACCOUNT, { password: field(fd, "password") });
  });
  if (r.error) return r;
  (await cookies()).delete(SESSION_COOKIE);
  redirect(PATHS.LOGIN);
}
