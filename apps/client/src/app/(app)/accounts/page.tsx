import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { AccountsContainer } from "@/containers/accounts/AccountsContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.accounts };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string; archived?: string; detail?: string; dm?: string }> }) {
  return <AccountsContainer sp={await searchParams} />;
}
