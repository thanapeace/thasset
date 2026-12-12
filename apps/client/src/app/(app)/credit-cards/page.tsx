import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { CreditCardsContainer } from "@/containers/credit-cards/CreditCardsContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.creditCards };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  return <CreditCardsContainer sp={await searchParams} />;
}
