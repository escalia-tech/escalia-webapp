import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { EmergencyContacts } from "@/features/rights/components/emergency-contacts";
import { HelpContacts } from "@/features/rights/components/help-contacts";
import { RightsTopics } from "@/features/rights/components/rights-topics";
import { parseAudience, type RightsGuide } from "@/features/rights/schemas/rights.schema";
import { fetchRightsGuide } from "@/features/rights/server/rights.service";
import { Link } from "@/i18n/navigation";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const [t, query] = await Promise.all([getTranslations("rights"), searchParams]);
  const landlord = parseAudience(query.audience) === "LANDLORD";
  return {
    title: t(landlord ? "landlordTitle" : "title"),
    description: t("subtitle"),
    alternates: { canonical: landlord ? "/droits?audience=LANDLORD" : "/droits" },
  };
}

export default async function Page({ searchParams }: PageProps) {
  const [t, query, locale] = await Promise.all([getTranslations("rights"), searchParams, getLocale()]);
  const audience = parseAudience(query.audience);
  let guide: RightsGuide | undefined;
  try {
    guide = await fetchRightsGuide(audience, locale);
  } catch {
    guide = undefined;
  }
  const other = audience === "TENANT" ? "LANDLORD" : "TENANT";
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">
          {t(audience === "LANDLORD" ? "landlordTitle" : "title")}
        </h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
        <Link
          href={(other === "LANDLORD" ? "/droits?audience=LANDLORD" : "/droits") as `/${string}`}
          className="text-sm underline underline-offset-4"
        >
          {t(other === "LANDLORD" ? "toLandlord" : "toTenant")}
        </Link>
      </header>
      {guide ? (
        <>
          <EmergencyContacts contacts={guide.contacts} />
          <RightsTopics articles={guide.articles} />
          <HelpContacts contacts={guide.contacts} />
        </>
      ) : (
        <Callout tone="warning">{t("unavailable")}</Callout>
      )}
      <LegalDisclaimer variant="information" />
    </div>
  );
}
