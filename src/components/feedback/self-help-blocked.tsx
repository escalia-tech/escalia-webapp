import { useTranslations } from "next-intl";

import { Callout } from "./callout";

/**
 * FR-ARR-06 BR-3: shown where a landlord text was refused because it mentions a forbidden action (changing the lock,
 * cutting a service, entering without notice…). Explains why, in plain words, and what the landlord can lawfully do.
 */
export function SelfHelpBlocked() {
  const t = useTranslations("feedback.selfHelp");
  return (
    <Callout tone="warning" role="alert" title={t("title")}>
      <div className="grid gap-2">
        <p>{t("why")}</p>
        <p className="font-medium">{t("instead")}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("alternatives.facts")}</li>
          <li>{t("alternatives.talk")}</li>
          <li>{t("alternatives.tal")}</li>
        </ul>
        <a className="underline" href={t("talUrl")} target="_blank" rel="noreferrer">
          {t("talLink")}
        </a>
      </div>
    </Callout>
  );
}
