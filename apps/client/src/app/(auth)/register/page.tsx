import { redirect } from "next/navigation";
import { PATHS } from "@/constants/path";
import { adminOnlyLogin, guestOnly } from "@/libs/mode";
import { authMessages } from "@/containers/auth/messages";
import { getMessages } from "@/i18n/server";
import { RegisterContainer } from "@/containers/auth/RegisterContainer";

export async function generateMetadata() {
  return { title: (await getMessages(authMessages)).register };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  if (guestOnly()) redirect(PATHS.HOME); // no accounts on this server
  if (adminOnlyLogin()) redirect(PATHS.LOGIN); // no sign-up; admins sign in
  return <RegisterContainer />;
}
