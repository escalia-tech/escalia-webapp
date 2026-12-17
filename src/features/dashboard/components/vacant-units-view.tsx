"use client";

import { useMemo, useState } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Link } from "@/i18n/navigation";

import type { DashboardPage } from "../schemas/dashboard.schema";

type VacantUnit = DashboardPage["vacantUnits"][number];

export function VacantUnitsView({ units }: { units: VacantUnit[] }) {
  const t = useTranslations("dashboard.vacancies");
  const format = useFormatter();
  const [building, setBuilding] = useState("all");
  const buildings = useMemo(() => [...new Set(units.map((unit) => unit.buildingName))].sort(), [units]);
  const visible = building === "all" ? units : units.filter((unit) => unit.buildingName === building);

  return (
    <div className="grid gap-4">
      <div className="grid gap-2 sm:max-w-sm">
        <label htmlFor="vacant-building" className="text-sm font-medium">
          {t("building")}
        </label>
        <NativeSelect id="vacant-building" value={building} onChange={(event) => setBuilding(event.target.value)}>
          <option value="all">{t("allBuildings")}</option>
          {buildings.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </NativeSelect>
      </div>
      {visible.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-6 text-sm">{t("empty")}</CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((unit) => (
            <li key={unit.unitId ?? `${unit.buildingName}-${unit.unitLabel}`}>
              <Card className="hover:bg-muted/30 h-full transition-colors">
                <CardContent className="grid gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{unit.unitLabel}</p>
                    <p className="text-muted-foreground text-sm">{unit.buildingName}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">{t("vacantFor")}</dt>
                      <dd>{unit.daysVacant == null ? t("unknown") : t("days", { count: unit.daysVacant })}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("lastRent")}</dt>
                      <dd className="tabular-nums">
                        {unit.lastRentCents == null
                          ? "—"
                          : format.number(unit.lastRentCents / 100, { style: "currency", currency: "CAD" })}
                      </dd>
                    </div>
                  </dl>
                  {unit.unitId ? (
                    <Button asChild className="w-full" variant="outline">
                      <Link href={`/units/${unit.unitId}?tab=listing` as `/${string}`}>{t("manageListing")}</Link>
                    </Button>
                  ) : (
                    <p className="text-muted-foreground text-xs">{t("unitUnavailable")}</p>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
