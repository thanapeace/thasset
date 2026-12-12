import { shell } from "@/components/messages";
import { InsuranceContainer } from "@/containers/insurance/InsuranceContainer";
import { getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.insurance };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  return <InsuranceContainer sp={await searchParams} />;
}
