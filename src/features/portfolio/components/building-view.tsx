import { useFormatter, useTranslations } from "next-intl";

import { SectionError } from "@/components/feedback/section-error";
import { Can } from "@/components/layout/nav-audience";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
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
 * areas. `occupancy` is left out when the leases could not be read: the units still show, without a state. A failed
 * unit-finances request gets its own recovery state so rent and balances do not silently disappear.
 */
export function BuildingView({
  building,
  occupancy,
  finances,
  financesUnavailable = false,
}: {
  building: BuildingPage;
  occupancy: Map<string, UnitOccupancy> | undefined;
  finances?: UnitFinance[];
  financesUnavailable?: boolean;
}) {
  const t = useTranslations("portfolio.detail");
  const format = useFormatter();
  const byUnit = new Map(finances?.map((unit) => [unit.unitId, unit]));
  const money = (amount: number) => format.number(amount / 100, { style: "currency", currency: "CAD" });
  const balanceLine = (cents: number | null, status: UnitFinance["leaseStatus"]) => {
    if (cents === null) return t(status === "RECORDED" ? "balanceUnconfirmed" : "balanceUnavailable");
    return cents < 0 ? t("unitCredit", { amount: money(-cents) }) : t("unitBalance", { amount: money(cents) });
  };
  const { address } = building;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {financesUnavailable ? <SectionError title={t("financialsTitle")} /> : null}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("units")}</CardTitle>
        </CardHeader>
        <CardContent>
          {building.archived ? null : (
            <Can permission="buildings-edit">
              <AddUnitForm buildingId={building.id} />
            </Can>
          )}
          {building.units.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noUnits")}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {building.units.map((unit) => {
                const lives = occupancy?.get(unit.id);
                const finance = byUnit.get(unit.id);
                let state = occupancy ? t("vacant") : t("occupancyUnavailable");
                if (unit.archived) state = t("archived");
                else if (lives) state = t("occupied");
                return (
                  <li key={unit.id} className="grid gap-2 rounded-lg border p-3">
                    <Link
                      href={`/units/${unit.id}` as `/${string}`}
                      className="hover:bg-muted focus-visible:ring-ring/50 grid min-h-11 gap-1 rounded-md p-1 outline-none focus-visible:ring-3"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{unit.label}</span>
                        <Badge variant={lives && !unit.archived ? "secondary" : "outline"}>{state}</Badge>
                      </span>
                      {finance && !unit.archived ? (
                        <span className="text-muted-foreground grid gap-1 text-sm">
                          <span>
                            {finance.rent.amountCents === null
                              ? t("rentUnavailable")
                              : t("unitRent", { amount: money(finance.rent.amountCents) })}
                          </span>
                          <span>{balanceLine(finance.balance.amountCents, finance.leaseStatus)}</span>
                        </span>
                      ) : null}
                      {lives && lives.tenants.length > 0 ? (
                        <span className="text-muted-foreground truncate text-sm">{lives.tenants.join(", ")}</span>
                      ) : null}
                    </Link>
                    <Sheet>
                      <SheetTrigger asChild>
                        <Button type="button" size="sm" variant="ghost" className="justify-self-start">
                          {t("quickView")}
                        </Button>
                      </SheetTrigger>
                      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
                        <SheetHeader>
                          <SheetTitle>{unit.label}</SheetTitle>
                          <SheetDescription>
                            {address.civicNumber} {address.street}, {address.city}
                          </SheetDescription>
                        </SheetHeader>
                        <dl className="grid gap-4 px-4">
                          <Fact label={t("status")}>{state}</Fact>
                          {lives?.tenants.length ? <Fact label={t("tenants")}>{lives.tenants.join(", ")}</Fact> : null}
                          {finance && !unit.archived ? (
                            <>
                              <Fact label={t("unitRent")}>
                                {finance.rent.amountCents === null
                                  ? t("rentUnavailable")
                                  : money(finance.rent.amountCents)}
                              </Fact>
                              <Fact label={t("unitBalance")}>
                                {balanceLine(finance.balance.amountCents, finance.leaseStatus)}
                              </Fact>
                            </>
                          ) : null}
                        </dl>
                        <div className="p-4">
                          <Button asChild>
                            <Link href={`/units/${unit.id}` as `/${string}`}>{t("openUnit")}</Link>
                          </Button>
                        </div>
                      </SheetContent>
                    </Sheet>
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
