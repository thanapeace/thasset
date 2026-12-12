import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { LoansContainer } from "@/containers/loans/LoansContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.loans };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  return <LoansContainer sp={await searchParams} />;
}
