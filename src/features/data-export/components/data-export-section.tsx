import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { getServerEnv } from "@/server/config/env";

import type { DataExports } from "../schemas/data-export.schema";
import { fetchDataExports } from "../server/data-export.service";
import { DataExportCard } from "./data-export-card";

/** The "Télécharger mes données" section of the privacy settings; absent when no BFF is configured (demo mode). */
export async function DataExportSection() {
  if (!getServerEnv().bffBaseUrl) return null;
  let exports: DataExports;
  try {
    exports = await fetchDataExports(await getLocale());
  } catch {
    const t = await getTranslations("settings.privacy.dataExport");
    return <Callout tone="warning">{t("unavailable")}</Callout>;
  }
  return <DataExportCard exports={exports} />;
}
