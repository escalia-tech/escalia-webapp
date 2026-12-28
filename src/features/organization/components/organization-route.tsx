import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { Can } from "@/components/layout/nav-audience";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PaymentInstructionsSettings } from "@/features/payment-methods/components/payment-instructions-settings";
import { fetchPaymentInstructions } from "@/features/payment-methods/server/payment-methods.service";
import {
  BuildingDepositEmails,
  DepositEmailSettings,
} from "@/features/rent-payments/components/deposit-email-settings";
import { fetchDepositEmails } from "@/features/rent-payments/server/rent-payments.service";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { fetchOrganization, fetchOrganizationClosure } from "../server/organization.service";
import { CloudOcrSetting } from "./cloud-ocr-setting";
import { CreateOrganizationCard } from "./create-organization-card";
import { InviteCoOwnerForm } from "./invite-co-owner-form";
import { OrganizationDangerZone } from "./organization-danger-zone";
import { RenameOrganizationForm } from "./rename-organization-form";

/** Settings → Organization (FR-PORT-01): the name, who manages it, and creating it when there is none. */
export async function OrganizationRoute() {
  const [t, locale, format] = await Promise.all([
    getTranslations("organization.settings"),
    getLocale(),
    getFormatter(),
  ]);
  try {
    const [organization, deposit, instructions, closing] = await Promise.all([
      fetchOrganization(locale),
      settle(fetchDepositEmails(locale)),
      settle(fetchPaymentInstructions(locale)),
      settle(fetchOrganizationClosure(locale)),
    ]);
    const depositEmails = deposit.ok ? deposit.value : null;
    const paymentInstructions = instructions.ok ? instructions.value : null;
    return (
      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("title")}</CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </CardHeader>
          <CardContent>
            {organization.role === "OWNER" ? (
              <RenameOrganizationForm name={organization.name} />
            ) : (
              <dl className="grid gap-1">
                <dt className="text-muted-foreground text-sm">{t("name")}</dt>
                <dd className="text-sm font-medium">{organization.name}</dd>
              </dl>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("members")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <ul className="grid gap-2 text-sm">
              {organization.members.map((member) => (
                <li key={member.personId} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{member.displayName}</span>
                  <span className="text-muted-foreground flex items-center gap-2">
                    {member.acceptedAt
                      ? t("since", { date: format.dateTime(new Date(member.acceptedAt), { dateStyle: "medium" }) })
                      : null}
                    <Badge variant="outline">{t(`roles.${member.role}`)}</Badge>
                  </span>
                </li>
              ))}
            </ul>
            {organization.role === "OWNER" ? (
              <Can flag="canCreateCollaborators">
                <InviteCoOwnerForm />
              </Can>
            ) : null}
          </CardContent>
        </Card>
        <CloudOcrSetting
          allowed={organization.cloudOcr}
          available={organization.cloudOcrAvailable}
          owner={organization.role === "OWNER"}
        />
        <section id="payments" aria-labelledby="organization-payments" className="grid scroll-mt-24 gap-4">
          <h2 id="organization-payments" className="text-lg font-semibold">
            {t("payments")}
          </h2>
          {depositEmails ? (
            <>
              <DepositEmailSettings deposit={depositEmails.organization} />
              <BuildingDepositEmails buildings={depositEmails.buildings} />
            </>
          ) : (
            <SectionError title={t("payments")} />
          )}
          {paymentInstructions ? (
            <PaymentInstructionsSettings instructions={paymentInstructions} />
          ) : (
            <SectionError title={t("payments")} />
          )}
        </section>
        {closing.ok ? (
          <OrganizationDangerZone
            closure={closing.value}
            name={organization.name}
            owner={organization.role === "OWNER"}
          />
        ) : null}
      </div>
    );
  } catch (error) {
    if (isMissingOrganization(error)) return <CreateOrganizationCard />;
    return <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>;
  }
}
