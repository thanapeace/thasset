import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { RetirementContainer } from "@/containers/retirement/RetirementContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.retirement };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  return <RetirementContainer />;
}
