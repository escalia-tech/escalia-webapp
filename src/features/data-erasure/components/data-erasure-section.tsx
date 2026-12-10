import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { getServerEnv } from "@/server/config/env";

import type { DataErasurePreview } from "../schemas/data-erasure.schema";
import { fetchDataErasurePreview } from "../server/data-erasure.service";
import { DataErasureCard } from "./data-erasure-card";

/** The "Effacer mes données" section of the privacy settings; absent when no BFF is configured (demo mode). */
export async function DataErasureSection() {
  if (!getServerEnv().bffBaseUrl) return null;
  let preview: DataErasurePreview;
  try {
    preview = await fetchDataErasurePreview(await getLocale());
  } catch {
    const t = await getTranslations("settings.privacy.dataErasure");
    return <Callout tone="warning">{t("unavailable")}</Callout>;
  }
  return <DataErasureCard preview={preview} />;
}
