import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchRepairs } from "@/features/repairs/server/repairs.service";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import { invitationState } from "../schemas/leases.schema";
import { fetchLeases } from "../server/leases.service";
import { InvitationStatus } from "./invitation-status";

/** The people on the leases in force of one unit, including portal invitation status (FR-PORT-02 AC-8). */
export async function UnitOccupants({ unitId }: { unitId: string }) {
  const [t, tCommon, tRepairs, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("common"),
    getTranslations("repairs"),
    getLocale(),
  ]);
  try {
    const [leases, repairPage] = await Promise.all([
      fetchLeases(locale, unitId),
      fetchRepairs("landlord", 1, locale, unitId),
    ]);
    const inForce = leases.filter((lease) => ["SIGNED", "ACTIVE", "RECORDED"].includes(lease.status));
    const now = new Date();
    const people = inForce.flatMap((lease) =>
      lease.parties.map((party) => ({ leaseId: lease.id, party, invitation: invitationState(party, now) })),
    );
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>{t("unitOccupants.title")}</CardTitle>
            <CardDescription>{t("unitOccupants.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            {people.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {t("unitOccupants.none")} {t("unitOccupants.noneHint")}
              </p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {people.map(({ leaseId, party, invitation }) => (
                  <li
                    key={`${leaseId}-${party.personId}`}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <span>
                      <Link href={`/leases/${leaseId}` as `/${string}`} className="font-medium underline">
                        {party.legalName}
                      </Link>
                      <span className="text-muted-foreground ml-2">
                        {party.email || party.phone || t("unitOccupants.noContact")}
                      </span>
                    </span>
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Badge variant="outline">{t(`roles.${party.role}`)}</Badge>
                      <InvitationStatus state={invitation} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("unitOccupants.repairsTitle")}</CardTitle>
            <CardDescription>{t("unitOccupants.repairsDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {repairPage.items.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("unitOccupants.noRepairs")}</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {repairPage.items.map((repair) => (
                  <li
                    key={repair.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
                  >
                    <Link href={`/repairs/${repair.id}` as `/${string}`} className="font-medium underline">
                      {repair.reference} · {repair.locationLabel}
                    </Link>
                    <span className="text-muted-foreground">{tRepairs(`state.${repair.state}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </>
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}
