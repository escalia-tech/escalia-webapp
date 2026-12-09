import { getTranslations } from "next-intl/server";

import { PlannedModule } from "@/components/shared/planned-module";
import { MaintenanceCalendarSection } from "@/features/preventive/components/maintenance-calendar";
import { RepairListRoute } from "@/features/repairs/components/repair-routes";
import { parseRepairPage } from "@/features/repairs/schemas/repairs.schema";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata() {
  const t = await getTranslations("repairs");
  return { title: t("landlordTitle") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  if (!getServerEnv().bffBaseUrl) return <PlannedModule module="maintenance" />;
  return (
    <div className="grid gap-8">
      <RepairListRoute view="landlord" page={parseRepairPage((await searchParams).page)} />
      <MaintenanceCalendarSection />
    </div>
  );
}
