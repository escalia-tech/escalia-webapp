"use client";

import { useId, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCalendarDate } from "@/lib/dates";

import {
  type RentSplit,
  type SplitMode,
  type SplitOutcome,
  type SplitPlan,
  splitProblem,
  toTyped,
} from "../schemas/rent-split.schema";
import { acceptRentSplitAction, proposeRentSplitAction } from "../server/rent-split.actions";

function Plan({ plan, periodCents }: { plan: SplitPlan; periodCents: number }) {
  const t = useTranslations("leases.split");
  const format = useFormatter();
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  const shown = (value: number) => (plan.mode === "PERCENT" ? `${toTyped(value)} %` : money(value));
  return (
    <table className="w-full text-left" data-testid="rent-split-plan">
      <thead className="text-muted-foreground text-xs">
        <tr>
          <th className="pr-3 font-normal">{t("columns.tenant")}</th>
          <th className="pr-3 text-right font-normal">
            {t(plan.mode === "PERCENT" ? "columns.percent" : "columns.amount")}
          </th>
          <th className="pr-3 text-right font-normal">{t("columns.perPeriod")}</th>
        </tr>
      </thead>
      <tbody>
        {plan.shares.map((one) => (
          <tr key={one.personId} className="border-t">
            <td className="py-2 pr-3">{one.legalName}</td>
            <td className="py-2 pr-3 text-right">{one.value == null ? "—" : shown(one.value)}</td>
            <td className="py-2 pr-3 text-right">{one.shareCents == null ? "—" : money(one.shareCents)}</td>
          </tr>
        ))}
      </tbody>
      <caption className="text-muted-foreground caption-bottom pt-2 text-left text-xs">
        {t("period", { amount: money(periodCents) })}
      </caption>
    </table>
  );
}

function Proposer({
  leaseId,
  split,
  tenant,
  onOutcome,
  onClose,
}: {
  leaseId: string;
  split: RentSplit;
  tenant: boolean;
  onOutcome: (outcome: SplitOutcome) => void;
  onClose: () => void;
}) {
  const t = useTranslations("leases.split");
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<SplitMode>(split.current.mode);
  const id = useId();
  return (
    <form
      className="grid gap-3 rounded-md border p-3"
      action={(data) =>
        start(async () => {
          const outcome = await proposeRentSplitAction(leaseId, tenant, data);
          onOutcome(outcome);
          if (outcome.status === "done") onClose();
        })
      }
    >
      <h3 className="font-medium">{t("propose.title")}</h3>
      <label htmlFor={`${id}-mode`} className="grid gap-1 text-sm">
        {t("propose.mode")}
        <select
          id={`${id}-mode`}
          name="mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as SplitMode)}
          className="border-input bg-background rounded-md border p-2 text-sm"
        >
          <option value="PERCENT">{t("modes.PERCENT")}</option>
          <option value="AMOUNT">{t("modes.AMOUNT")}</option>
        </select>
      </label>
      <label htmlFor={`${id}-day`} className="grid gap-1 text-sm">
        {t("propose.day")}
        <Input id={`${id}-day`} type="date" name="effectiveFrom" required />
        <span className="text-muted-foreground text-xs">{t("propose.dayHint")}</span>
      </label>
      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-1">{t(mode === "PERCENT" ? "propose.percents" : "propose.amounts")}</legend>
        {split.current.shares.map((one) => (
          <label key={`${mode}-${one.personId}`} className="flex items-center gap-2">
            <input type="hidden" name="person" value={one.personId} />
            <span className="w-48 truncate">{one.legalName}</span>
            <Input
              name="value"
              inputMode="decimal"
              required
              defaultValue={mode === split.current.mode && one.value != null ? toTyped(one.value) : ""}
              className="w-32"
            />
            <span className="text-muted-foreground">{mode === "PERCENT" ? "%" : "$"}</span>
          </label>
        ))}
      </fieldset>
      {tenant ? null : (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="tenantsAgreed" />
          {t("propose.agreed")}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {t("propose.send")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t("propose.close")}
        </Button>
      </div>
    </form>
  );
}

/**
 * FR-LEDG-05: "Partage du loyer", a card of the lease for the landlord and of the tenant's lease for a tenant.
 * Nothing is shown for a lease with a single tenant.
 */
export function RentSplitPanel({
  leaseId,
  split,
  tenant = false,
}: {
  leaseId: string;
  split: RentSplit | null;
  tenant?: boolean;
}) {
  const t = useTranslations("leases.split");
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [accepting, startAccept] = useTransition();
  if (split !== null && split.current.shares.length < 2) return null;
  const pending = split?.pending;
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t(tenant ? "tenantDescription" : "description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {split === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {problem ? <Callout tone="danger">{t(`problems.${problem}` as never)}</Callout> : null}
        {split ? (
          <>
            <Plan plan={split.current} periodCents={split.periodCents} />
            {split.solidarity === "SOLIDARY" ? <Callout tone="info">{t("solidary")}</Callout> : null}
            {pending ? (
              <div className="grid gap-2 rounded-md border p-3" data-testid="rent-split-pending">
                <strong>{t("pending.title", { day: formatCalendarDate(pending.plan.effectiveFrom, "fr-CA") })}</strong>
                <Plan plan={pending.plan} periodCents={split.periodCents} />
                <p className="text-muted-foreground text-xs">
                  {t("pending.accepted", { count: pending.acceptedBy.length, total: pending.plan.shares.length })}
                </p>
                {tenant ? (
                  <div>
                    <Button
                      type="button"
                      disabled={accepting}
                      onClick={() =>
                        startAccept(async () =>
                          setProblem(splitProblem(await acceptRentSplitAction(leaseId, pending.id))),
                        )
                      }
                    >
                      {t("pending.accept")}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {open ? (
              <Proposer
                leaseId={leaseId}
                split={split}
                tenant={tenant}
                onOutcome={(next) => setProblem(splitProblem(next))}
                onClose={() => setOpen(false)}
              />
            ) : (
              <div>
                <Button type="button" variant="outline" onClick={() => setOpen(true)}>
                  {t("propose.open")}
                </Button>
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
