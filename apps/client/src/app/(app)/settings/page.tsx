import { shell } from "@/components/messages";
import { getMessages } from "@/i18n/server";
import { SettingsContainer } from "@/containers/settings/SettingsContainer";

export async function generateMetadata() {
  return { title: (await getMessages(shell)).nav.settings };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  return <SettingsContainer />;
}
