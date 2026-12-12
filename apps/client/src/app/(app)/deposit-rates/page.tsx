import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { ExchangeRatesContainer } from "@/containers/deposit-rates/ExchangeRates";
import { DepositRatesContainer } from "@/containers/deposit-rates/DepositRatesContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.depositRates };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; type?: string; term?: string; detail?: string; bank?: string; sort?: string; dir?: string; n?: string }> }) {
  const sp = await searchParams;
  return sp.tab === "fx" ? <ExchangeRatesContainer /> : <DepositRatesContainer sp={sp} />;
}
