import { getLocale, getTranslations } from "next-intl/server";

import { SectionError } from "@/components/feedback/section-error";
import { settle } from "@/server/bff-pages/sections";

import { fetchBuildingNotices } from "../server/notices.service";
import { NoticesPanel } from "./notices-panel";

/** The notices card of a building overview; a failure shows a message and leaves the rest of the page. */
export async function NoticesSection({
  buildingId,
  units,
}: {
  buildingId: string;
  units: { id: string; label: string }[];
}) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("notices")]);
  const notices = await settle(fetchBuildingNotices(buildingId, locale));
  if (!notices.ok) return <SectionError title={t("title")} />;
  return <NoticesPanel buildingId={buildingId} notices={notices.value} units={units} />;
}
