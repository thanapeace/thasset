import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { InvestmentsContainer } from "@/containers/investments/InvestmentsContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.investments };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string; fund?: string; cls?: string }> }) {
  return <InvestmentsContainer sp={await searchParams} />;
}
