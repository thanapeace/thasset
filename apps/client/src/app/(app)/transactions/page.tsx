import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { TransactionsContainer } from "@/containers/transactions/TransactionsContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.transactions };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; edit?: string; rec?: string; q?: string; bank?: string; n?: string }> }) {
  return <TransactionsContainer sp={await searchParams} />;
}
