import { getTranslations } from "next-intl/server";

import { MaintenanceCalendarSection } from "@/features/preventive/components/maintenance-calendar";
import { RepairListRoute } from "@/features/repairs/components/repair-routes";
import { parseRepairPage } from "@/features/repairs/schemas/repairs.schema";

export async function generateMetadata() {
  const t = await getTranslations("repairs");
  return { title: t("landlordTitle") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  return (
    <div className="grid gap-8">
      <RepairListRoute view="landlord" page={parseRepairPage((await searchParams).page)} />
      <MaintenanceCalendarSection />
    </div>
  );
}
