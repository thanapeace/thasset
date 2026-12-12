import { redirect } from "next/navigation";
import { PATHS } from "@/constants/path";
import { canSignUp, guestOnly } from "@/libs/mode";
import { authMessages } from "@/containers/auth/messages";
import { getMessages } from "@/i18n/server";
import { LoginContainer } from "@/containers/auth/LoginContainer";

export async function generateMetadata() {
  return { title: (await getMessages(authMessages)).login };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (guestOnly()) redirect(PATHS.HOME); // no accounts on this server
  return <LoginContainer sp={await searchParams} canSignUp={canSignUp()} />;
}
