import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchBuildings } from "@/features/portfolio/server/portfolio.service";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";

import { fetchBuildingContracts, fetchContractors } from "../server/contracts.service";
import { AddContractForm, AddContractorForm, EditContractForm, EndContractForm } from "./contract-forms";

/** The "Contrats récurrents" tab of a building: contracts, what they cost a month, and the forms (FR-PORT-06). */
export async function ContractsSection({ buildingId }: { buildingId: string }) {
  const [t, locale] = await Promise.all([getTranslations("contracts"), getLocale()]);
  const money = (cents: number) => formatMoney(cents, locale) ?? "";
  const day = (iso: string) => formatCalendarDate(iso, locale);
  try {
    const [page, contractors, buildings] = await Promise.all([
      fetchBuildingContracts(buildingId, locale),
      fetchContractors(locale),
      fetchBuildings({ q: undefined, page: 1, includeArchived: false }, locale),
    ]);
    const names = new Map(buildings.items.map((row) => [row.id, row.displayName]));
    const active = contractors.filter((c) => !c.archived);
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
        {page.items.length === 0 ? (
          <Callout tone="info">{t("empty")}</Callout>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3">
                    {t("columns.contract")}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t("columns.state")}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t("columns.term")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("columns.amount")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("columns.monthly")}
                  </th>
                  <th scope="col" className="py-2">
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.flatMap((contract) => [
                  <tr key={contract.id} className="align-top">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{contract.label ?? t(`category.${contract.category}`)}</div>
                      <div className="text-muted-foreground text-xs">
                        {[t(`category.${contract.category}`), contract.contractorName].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="py-2 pr-3">{t(`state.${contract.state}`)}</td>
                    <td className="py-2 pr-3">
                      {day(contract.startsOn)}
                      {(contract.currentTermEndsOn ?? contract.endsOn)
                        ? ` → ${day(contract.currentTermEndsOn ?? contract.endsOn ?? "")}`
                        : ""}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {money(contract.amountCents)} · {t(`billing.${contract.billingPeriod}`)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {money(
                        contract.buildings.find((share) => share.buildingId === buildingId)?.monthlyCents ??
                          contract.monthlyCents,
                      )}
                      {contract.buildings.length > 1 ? (
                        <div className="text-muted-foreground text-xs">
                          {t("sharedWithNames", {
                            names: contract.buildings
                              .filter((share) => share.buildingId !== buildingId)
                              .map((share) => names.get(share.buildingId) ?? t("otherBuilding"))
                              .join(", "),
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2">
                      {contract.state === "ENDED" ? null : <EndContractForm contractId={contract.id} />}
                    </td>
                  </tr>,
                  <tr key={`${contract.id}-edit`} className="border-b">
                    <td colSpan={6} className="pb-3">
                      <details>
                        <summary className="cursor-pointer text-sm font-medium">
                          {t("edit.summary", { name: contract.label ?? t(`category.${contract.category}`) })}
                        </summary>
                        <EditContractForm
                          contract={contract}
                          contractors={active}
                          buildings={buildings.items.map((row) => ({ id: row.id, name: row.displayName }))}
                        />
                      </details>
                    </td>
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>
        )}
        <AddContractorForm />
        <AddContractForm
          buildingId={buildingId}
          contractors={active}
          others={buildings.items
            .filter((row) => row.id !== buildingId)
            .map((row) => ({ id: row.id, name: row.displayName }))}
        />
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}?tab=contracts`);
    return <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>;
  }
}
