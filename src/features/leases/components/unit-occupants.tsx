import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import { invitationState } from "../schemas/leases.schema";
import { fetchLeases } from "../server/leases.service";
import { InvitationStatus } from "./invitation-status";

/** The people on the leases in force of one unit, including portal invitation status (FR-PORT-02 AC-8). */
export async function UnitOccupants({ unitId }: { unitId: string }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const inForce = (await fetchLeases(locale, unitId)).filter((lease) =>
      ["SIGNED", "ACTIVE", "RECORDED"].includes(lease.status),
    );
    const now = new Date();
    const people = inForce.flatMap((lease) =>
      lease.parties.map((party) => ({ leaseId: lease.id, party, invitation: invitationState(party, now) })),
    );
    return (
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
                <li key={`${leaseId}-${party.personId}`} className="flex flex-wrap items-center justify-between gap-3">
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
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}
