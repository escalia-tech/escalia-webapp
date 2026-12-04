import { getLocale } from "next-intl/server";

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
  const notices = await fetchBuildingNotices(buildingId, await getLocale());
  return <NoticesPanel buildingId={buildingId} notices={notices} units={units} />;
}
