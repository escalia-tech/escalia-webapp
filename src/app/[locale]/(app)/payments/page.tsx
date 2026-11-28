import { PlannedModule } from "@/components/shared/planned-module";
import { PaymentsRoute } from "@/features/payments/components/payments-route";
import { getServerEnv } from "@/server/config/env";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // With a BFF configured the page is the organization's own; without one it stays the labelled placeholder.
  if (getServerEnv().bffBaseUrl) return <PaymentsRoute rawQuery={await searchParams} />;
  return <PlannedModule module="payments" />;
}
