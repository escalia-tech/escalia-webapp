"use client";

import { useId, useState, useTransition } from "react";

import { CheckCircle2Icon, CircleIcon, InfoIcon, TruckIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

import { ADDRESS_MAX, type FinalBalance, type MoveOutOutcome, type TenantMoveOut } from "../schemas/move-out.schema";
import { confirmKeysAction, setForwardingAction } from "../server/move-out.actions";

function StepIcon({ done }: { done: boolean | null }) {
  if (done === null) return <InfoIcon aria-hidden className="text-muted-foreground mt-0.5 size-4" />;
  if (done) return <CheckCircle2Icon aria-hidden className="text-primary mt-0.5 size-4" />;
  return <CircleIcon aria-hidden className="text-muted-foreground mt-0.5 size-4" />;
}

/** A step of the checklist: done, to do, or a reminder only (null). */
function Step({ done, title, children }: { done: boolean | null; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <StepIcon done={done} />
      <span className="font-medium">{title}</span>
      <div className="col-start-2 grid gap-2 text-sm">{children}</div>
    </li>
  );
}

function Problem({ outcome }: { outcome: MoveOutOutcome | undefined }) {
  const t = useTranslations("leases.moveOut.problems");
  if (!outcome || outcome.status === "done") return null;
  return (
    <Callout tone="danger" role="alert">
      {outcome.status === "refused" ? (outcome.message ?? t("refused")) : t(outcome.reason)}
    </Callout>
  );
}

function Address({ view }: { view: TenantMoveOut }) {
  const t = useTranslations("leases.moveOut.tenant");
  const id = useId();
  const [editing, setEditing] = useState(!view.forwarding);
  const [declined, setDeclined] = useState(view.forwarding?.declined ?? false);
  const [outcome, setOutcome] = useState<MoveOutOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  const given = view.forwarding;
  if (given && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span>{given.declined ? t("addressDeclined") : given.address}</span>
        <Button type="button" variant="link" className="h-auto p-0" onClick={() => setEditing(true)}>
          {t("change")}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="grid gap-2"
      action={(form) =>
        start(async () => {
          const result = await setForwardingAction(view.leaseId, form);
          setOutcome(result);
          if (result.status === "done") setEditing(false);
        })
      }
    >
      <label htmlFor={`${id}-address`} className="text-muted-foreground text-xs">
        {t("addressHint")}
      </label>
      <Textarea
        id={`${id}-address`}
        name="address"
        rows={2}
        maxLength={ADDRESS_MAX}
        disabled={declined}
        defaultValue={given?.address ?? ""}
      />
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-declined`}
          name="declined"
          checked={declined}
          onCheckedChange={(value) => setDeclined(value === true)}
        />
        <label htmlFor={`${id}-declined`}>{t("decline")}</label>
      </div>
      <Problem outcome={outcome} />
      <div>
        <Button type="submit" size="sm" disabled={pending}>
          {t("saveAddress")}
        </Button>
      </div>
    </form>
  );
}

function Keys({ view }: { view: TenantMoveOut }) {
  const t = useTranslations("leases.moveOut.tenant");
  const locale = useLocale();
  const [outcome, setOutcome] = useState<MoveOutOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  const keys = view.keys;
  if (!keys) return <p className="text-muted-foreground">{t("keysWaiting")}</p>;
  return (
    <>
      <p>
        {t("keysRecorded", { count: keys.count, date: formatCalendarDate(keys.returnedOn, locale) })}
        {keys.note ? ` · ${keys.note}` : ""}
      </p>
      {keys.confirmedAt ? (
        <p className="text-muted-foreground">{t("keysConfirmed")}</p>
      ) : (
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => setOutcome(await confirmKeysAction(view.leaseId)))}
          >
            {t("confirmKeys")}
          </Button>
        </div>
      )}
      <Problem outcome={outcome} />
    </>
  );
}

function Balance({ balance }: { balance: FinalBalance | undefined }) {
  const t = useTranslations("leases.moveOut.tenant");
  const locale = useLocale();
  if (balance === undefined) return <p className="text-muted-foreground">{t("balanceUnknown")}</p>;
  if (balance.kind === "none") return <p>{t("balanceNone")}</p>;
  const amount = formatMoney(balance.cents, locale) ?? "";
  return <p>{t(balance.kind === "due" ? "balanceDue" : "balanceCredit", { amount })}</p>;
}

/**
 * "Votre départ" (FR-TEN-07 BR-1, BR-2, section 7): the checklist from 30 days before the end, then the read-only
 * banner. The final statement and the data export come with their own steps of the ticket.
 */
export function TenantMoveOutCard({
  view,
  balance,
  leaseId,
}: {
  view: TenantMoveOut;
  balance: FinalBalance | undefined;
  leaseId: string;
}) {
  const t = useTranslations("leases.moveOut.tenant");
  const locale = useLocale();
  const day = (value: string) => formatCalendarDate(value, locale);
  if (view.readOnly) {
    return (
      <Callout tone="info" title={t("endedTitle")}>
        {t("ended", { date: day(view.dates.accessUntil) })}
      </Callout>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TruckIcon aria-hidden className="size-5" />
          {t("title", { date: day(view.dates.endDate) })}
        </CardTitle>
        <CardDescription>{t("description", { date: day(view.dates.endDate) })}</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-4">
          <Step done={Boolean(view.forwarding)} title={t("address")}>
            <Address view={view} />
          </Step>
          <Step done={Boolean(view.keys?.confirmedAt)} title={t("keys")}>
            <Keys view={view} />
          </Step>
          {view.role === "TENANT" ? (
            <Step done={balance?.kind === "none"} title={t("balance")}>
              <Balance balance={balance} />
              <p className="text-muted-foreground text-xs">{t("balanceHint")}</p>
            </Step>
          ) : null}
          <Step done={null} title={t("documents")}>
            <p>{t("documentsHint", { date: day(view.dates.accessUntil) })}</p>
            <div>
              <Button asChild size="sm" variant="outline">
                <Link href={`/tenant/${leaseId}?tab=documents` as `/${string}`}>{t("documentsAction")}</Link>
              </Button>
            </div>
          </Step>
          <Step done={null} title={t("meters")}>
            <p className="text-muted-foreground">{t("metersHint")}</p>
          </Step>
        </ol>
      </CardContent>
    </Card>
  );
}
