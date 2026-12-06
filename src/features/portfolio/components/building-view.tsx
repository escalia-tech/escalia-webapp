import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

import type { BuildingPage } from "../schemas/portfolio.schema";
import type { UnitFinance } from "../schemas/unit-finances";
import type { UnitOccupancy } from "../schemas/unit-occupancy";
import { AddUnitForm } from "./add-unit-form";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

/**
 * The building's units first, each with whether someone lives there and who (UX audit PR-8), then its facts and common
 * areas. `occupancy` is left out when the leases could not be read: the units still show, without a state.
 */
export function BuildingView({
  building,
  occupancy,
  finances,
}: {
  building: BuildingPage;
  occupancy: Map<string, UnitOccupancy> | undefined;
  finances?: UnitFinance[];
}) {
  const t = useTranslations("portfolio.detail");
  const format = useFormatter();
  const byUnit = new Map(finances?.map((unit) => [unit.unitId, unit]));
  const money = (amount: number) => format.number(amount / 100, { style: "currency", currency: "CAD" });
  const { address } = building;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("units")}</CardTitle>
        </CardHeader>
        <CardContent>
          {building.archived ? null : <AddUnitForm buildingId={building.id} />}
          {building.units.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noUnits")}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {building.units.map((unit) => {
                const lives = occupancy?.get(unit.id);
                const finance = byUnit.get(unit.id);
                let state = t("vacant");
                if (unit.archived) state = t("archived");
                else if (lives) state = t("occupied");
                return (
                  <li key={unit.id}>
                    <Link
                      href={`/units/${unit.id}` as `/${string}`}
                      className="hover:bg-muted focus-visible:ring-ring/50 grid min-h-11 gap-1 rounded-lg border p-3 outline-none focus-visible:ring-3"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{unit.label}</span>
                        {occupancy || unit.archived ? (
                          <Badge variant={lives && !unit.archived ? "secondary" : "outline"}>{state}</Badge>
                        ) : null}
                      </span>
                      {finance && !unit.archived ? (
                        <span className="text-muted-foreground grid gap-1 text-sm">
                          <span>
                            {finance.rent.amountCents === null
                              ? t("rentUnavailable")
                              : t("unitRent", { amount: money(finance.rent.amountCents) })}
                          </span>
                          <span>
                            {finance.balance.amountCents === null
                              ? t(finance.leaseStatus === "RECORDED" ? "balanceUnconfirmed" : "balanceUnavailable")
                              : finance.balance.amountCents < 0
                                ? t("unitCredit", { amount: money(-finance.balance.amountCents) })
                                : t("unitBalance", { amount: money(finance.balance.amountCents) })}
                          </span>
                        </span>
                      ) : null}
                      {lives && lives.tenants.length > 0 ? (
                        <span className="text-muted-foreground truncate text-sm">{lives.tenants.join(", ")}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {building.displayName}
            {building.archived ? <Badge variant="secondary">{t("archived")}</Badge> : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Fact label={t("code")}>
              <span className="font-mono">{building.code}</span>
            </Fact>
            <Fact label={t("address")}>
              {address.civicNumber} {address.street}, {address.city} {address.postalCode}
            </Fact>
            <Fact label={t("jurisdiction")}>{building.jurisdiction}</Fact>
            <Fact label={t("timeZone")}>{building.timeZone}</Fact>
            {building.yearBuilt ? <Fact label={t("yearBuilt")}>{building.yearBuilt}</Fact> : null}
          </dl>
          {building.codeLocked ? <p className="text-muted-foreground mt-3 text-sm">{t("codeLocked")}</p> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("commonAreas")}</CardTitle>
        </CardHeader>
        <CardContent>
          {building.commonAreas.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noCommonAreas")}</p>
          ) : (
            <ul className="list-disc pl-5">
              {building.commonAreas.map((area) => (
                <li key={area.id}>{area.name}</li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
