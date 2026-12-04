import { getLocale } from "next-intl/server";

import { Card, CardContent } from "@/components/ui/card";

import { fetchDepositEmails } from "../server/rent-payments.service";
import { DepositEmailSettings } from "./deposit-email-settings";

/**
 * FR-TEN-02: on a building's overview, where its tenants send the rent. The building uses the organization's address
 * unless it has its own; nothing shows when the core cannot answer, so the rest of the page still does.
 */
export async function BuildingDepositEmail({ buildingId }: { buildingId: string }) {
  const deposits = await fetchDepositEmails(await getLocale());
  if (!deposits) return null;
  const own = deposits.buildings.find((one) => one.buildingId === buildingId);
  return (
    <Card>
      <CardContent>
        <DepositEmailSettings
          deposit={own ?? { buildingId, autodepositDeclared: false }}
          building={{ id: buildingId, organizationEmail: deposits.organization.email }}
        />
      </CardContent>
    </Card>
  );
}
