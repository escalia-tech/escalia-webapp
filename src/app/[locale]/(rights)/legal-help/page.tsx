import { getTranslations } from "next-intl/server";

import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";

const referrals = {
  landlords: [
    ["barreau", "https://www.barreau.qc.ca/fr/grand-public/acces-justice/services-reference/"],
    ["notaires", "https://trouverunnotaire.cnq.org/"],
    ["corpiq", "https://www.corpiq.com/"],
    ["apq", "https://www.apq.org/"],
  ],
  tenants: [
    ["legalAid", "https://www.csj.qc.ca/"],
    ["committees", "https://rclalq.qc.ca/comites-logement/"],
    ["tal", "https://www.tal.gouv.qc.ca/fr/nous-joindre"],
  ],
} as const;

export default async function LegalHelpPage() {
  const [t, a11y] = await Promise.all([getTranslations("common.legalDisclaimer"), getTranslations("common.a11y")]);

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <LegalDisclaimer variant="long" />
      {(["landlords", "tenants"] as const).map((audience) => (
        <section key={audience} className="grid gap-2">
          <h2 className="text-lg font-semibold">{t(audience)}</h2>
          <ul className="grid gap-2">
            {referrals[audience].map(([key, href]) => (
              <li key={key}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  {t(`referrals.${key}`)}
                  <span className="sr-only"> ({a11y("externalLink")})</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
