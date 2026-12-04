import { getLocale } from "next-intl/server";

import { fetchEntries } from "../server/entries.service";
import { EntriesCard } from "./entries-card";

/** The "Accès au logement" card of a unit: notices of entry, urgent entries and notices of major work. */
export async function UnitEntries({ unitId }: { unitId: string }) {
  return <EntriesCard unitId={unitId} entries={await fetchEntries(unitId, await getLocale())} />;
}
