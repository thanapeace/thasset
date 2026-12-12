import { DashboardContainer } from "@/containers/dashboard/DashboardContainer";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  return <DashboardContainer sp={await searchParams} />;
}
