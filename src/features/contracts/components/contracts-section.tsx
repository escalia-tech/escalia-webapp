import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchAllBuildings } from "@/features/portfolio/server/portfolio.service";
import { formatMoney } from "@/lib/format";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { fetchBuildingContracts, fetchContractors } from "../server/contracts.service";
import { ContractsManager } from "./contracts-manager";

/** The "Contrats récurrents" tab of a building: contracts, what they cost a month, and the forms (FR-PORT-06). */
export async function ContractsSection({ buildingId }: { buildingId: string }) {
  const [t, locale] = await Promise.all([getTranslations("contracts"), getLocale()]);
  const money = (cents: number) => formatMoney(cents, locale) ?? "";
  try {
    const [page, contractorResult, buildingResult] = await Promise.all([
      fetchBuildingContracts(buildingId, locale),
      settle(fetchContractors(locale)),
      settle(fetchAllBuildings(locale)),
    ]);
    const active = contractorResult.ok ? contractorResult.value.filter((c) => !c.archived) : [];
    return (
      <section aria-labelledby="contracts-title" className="grid gap-4">
        <h2 id="contracts-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <Card>
          <CardHeader>
            <CardTitle>{t("cost.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{money(page.costs.monthlyCents)}</p>
            <p className="text-muted-foreground text-sm">{t("cost.count", { count: page.costs.contracts })}</p>
          </CardContent>
        </Card>
        {!contractorResult.ok ? <SectionError title={t("fields.contractor")} /> : null}
        {!buildingResult.ok ? <SectionError title={t("edit.buildings")} /> : null}
        <ContractsManager
          buildingId={buildingId}
          contracts={page.items}
          contractors={active}
          buildings={
            buildingResult.ok ? buildingResult.value.map((row) => ({ id: row.id, name: row.displayName })) : []
          }
          lookupsAvailable={contractorResult.ok && buildingResult.ok}
          locale={locale}
        />
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}?tab=contracts`);
    return <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>;
  }
}
