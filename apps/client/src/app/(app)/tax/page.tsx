import { shell } from "@/components/messages";
import { TaxContainer } from "@/containers/tax/TaxContainer";
import { getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.tax };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const y = Number((await searchParams).year);
  return <TaxContainer year={Number.isInteger(y) && y >= 2000 ? y : undefined} />;
}
