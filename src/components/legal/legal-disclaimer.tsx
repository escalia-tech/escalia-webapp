import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Link } from "@/i18n/navigation";

/** FR-ARR-05: the disclaimer at the point a user reviews a draft or reads legal information. */
export function LegalDisclaimer({ variant }: { variant: "draft" | "information" | "long" }) {
  const t = useTranslations("common.legalDisclaimer");
  return (
    <Callout data-testid="legal-disclaimer">
      <p>{t(variant)}</p>
      {variant === "long" ? null : (
        <Link href="/legal-help" className="underline underline-offset-4">
          {t("title")}
        </Link>
      )}
    </Callout>
  );
}
