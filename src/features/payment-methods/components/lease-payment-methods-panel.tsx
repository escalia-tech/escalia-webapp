"use client";

import { useId, useState, useTransition } from "react";

import { Scale } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_METHODS, type PaymentMethod } from "@/features/rent-payments/schemas/rent-payments.schema";

import {
  type LeasePaymentMethods,
  type MethodRequest,
  NOTE_MAX,
  OTHER_LABEL_MAX,
  pendingOf,
} from "../schemas/payment-methods.schema";
import { decidePaymentMethodRequestAction, setAcceptedPaymentMethodsAction } from "../server/payment-methods.actions";
import { MethodName, RequestBadge, useMethodProblem } from "./shared";

/**
 * FR-TEN-03 on the lease: the methods it accepts, how each tenant pays, and the requests waiting for an answer, with
 * the answer one click away. Removing a tenant's method asks them first (BR-8).
 */
export function LeasePaymentMethodsPanel({ leaseId, view }: { leaseId: string; view: LeasePaymentMethods }) {
  const t = useTranslations("payments.methods.lease");
  const [editing, setEditing] = useState(false);
  const pending = pendingOf(view.requests);
  const decided = view.requests.filter((one) => one.state !== "PENDING");
  return (
    <Card aria-labelledby="lease-payment-methods">
      <CardHeader>
        <CardTitle id="lease-payment-methods">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
        {view.hasTerms ? (
          <CardAction>
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {view.hasTerms ? null : <p className="text-muted-foreground text-sm">{t("noTerms")}</p>}
        {view.accepted.length > 0 ? (
          <ul aria-label={t("accepted")} className="flex flex-wrap gap-2">
            {view.accepted.map((method) => (
              <li key={method}>
                <Badge variant="secondary">
                  <MethodName method={method} otherLabel={view.otherMethodLabel} />
                </Badge>
              </li>
            ))}
          </ul>
        ) : null}
        {pending.length > 0 ? (
          <section aria-labelledby="lease-method-requests" className="grid gap-2">
            <h3 id="lease-method-requests" className="text-sm font-medium">
              {t("pending", { count: pending.length })}
            </h3>
            {pending.map((request) => (
              <PendingRequest key={request.id} leaseId={leaseId} request={request} />
            ))}
          </section>
        ) : null}
        {view.tenants.length > 0 ? (
          <section aria-labelledby="lease-method-tenants" className="grid gap-2">
            <h3 id="lease-method-tenants" className="text-sm font-medium">
              {t("tenants")}
            </h3>
            <ul className="grid gap-1 text-sm">
              {view.tenants.map((tenant) => (
                <li key={tenant.personId} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{tenant.name}</span>
                  <span>
                    <MethodName method={tenant.method} otherLabel={view.otherMethodLabel} />
                  </span>
                  {tenant.chosen ? null : <span className="text-muted-foreground">· {t("default")}</span>}
                  {tenant.postdatedChequesVoluntary ? <Badge variant="outline">{t("postdated")}</Badge> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {decided.length > 0 ? (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="link" className="px-0">
                {t("history", { count: decided.length })}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="grid gap-1 text-sm">
                {decided.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center gap-2">
                    <span>{t(`kinds.${request.kind}`, { name: request.tenantName })}</span>
                    <MethodName method={request.method} otherLabel={request.note} />
                    <RequestBadge state={request.state} />
                    {request.reason ? <span className="text-muted-foreground">{request.reason}</span> : null}
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </CardContent>
      {view.hasTerms ? <EditDialog leaseId={leaseId} view={view} open={editing} onOpenChange={setEditing} /> : null}
    </Card>
  );
}

/** A tenant's request to add a method (BR-5), or the landlord's own removal waiting for a tenant (BR-8). */
function PendingRequest({ leaseId, request }: { leaseId: string; request: MethodRequest }) {
  const t = useTranslations("payments.methods.lease.request");
  const problem = useMethodProblem();
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [selfHelp, setSelfHelp] = useState(false);
  const [pending, start] = useTransition();
  const reasonId = useId();
  const decide = (form: FormData) =>
    start(async () => {
      const outcome = await decidePaymentMethodRequestAction(leaseId, request.id, form);
      setSelfHelp(outcome.status === "refused" && outcome.selfHelp === true);
      setError(problem(outcome));
    });
  if (request.kind === "REMOVE_METHOD") {
    return (
      <p className="rounded-md border p-3 text-sm">
        {t.rich("waiting", {
          name: request.tenantName,
          method: () => <MethodName method={request.method} />,
        })}
      </p>
    );
  }
  return (
    <div className="grid gap-2 rounded-md border p-3">
      <p className="text-sm">
        {t.rich("asks", {
          name: request.tenantName,
          method: () => (
            <strong>
              <MethodName method={request.method} otherLabel={request.note} />
            </strong>
          ),
        })}
      </p>
      {request.note ? <p className="text-muted-foreground text-sm">« {request.note} »</p> : null}
      {declining ? (
        <form action={decide} className="grid gap-2">
          <input type="hidden" name="accept" value="false" />
          <Label htmlFor={reasonId}>{t("reason")}</Label>
          <Textarea id={reasonId} name="reason" required maxLength={NOTE_MAX} rows={2} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={pending}>
              {t("confirmDecline")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDeclining(false)}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <form action={decide}>
            <input type="hidden" name="accept" value="true" />
            <Button type="submit" size="sm" disabled={pending}>
              {t("accept")}
            </Button>
          </form>
          <Button type="button" size="sm" variant="outline" onClick={() => setDeclining(true)}>
            {t("decline")}
          </Button>
        </div>
      )}
      <p className="text-muted-foreground text-xs">{t("agreement")}</p>
      {selfHelp ? <SelfHelpBlocked /> : null}
      {error && !selfHelp ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** BR-1, BR-2, BR-8: the accepted methods; no "post-dated cheques required" option exists. */
function EditDialog({
  leaseId,
  view,
  open,
  onOpenChange,
}: {
  leaseId: string;
  view: LeasePaymentMethods;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("payments.methods.lease.editor");
  const problem = useMethodProblem();
  const [checked, setChecked] = useState<PaymentMethod[]>(view.accepted);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const labelId = useId();
  const chosenByTenants = new Set(view.tenants.filter((one) => one.chosen).map((one) => one.method));
  const removingChosen = [...chosenByTenants].some((method) => !checked.includes(method));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          action={(form) =>
            start(async () => {
              const said = problem(await setAcceptedPaymentMethodsAction(leaseId, form));
              setError(said);
              if (!said) onOpenChange(false);
            })
          }
          className="grid gap-4"
        >
          <fieldset className="grid gap-2">
            <legend className="sr-only">{t("title")}</legend>
            {PAYMENT_METHODS.map((method) => (
              <label
                key={method}
                className="has-[:checked]:border-primary flex cursor-pointer items-center gap-3 rounded-md border p-3"
              >
                <input
                  type="checkbox"
                  name="methods"
                  value={method}
                  checked={checked.includes(method)}
                  onChange={(event) =>
                    setChecked((now) => (event.target.checked ? [...now, method] : now.filter((one) => one !== method)))
                  }
                  className="accent-primary size-4"
                />
                <span className="font-medium">
                  <MethodName method={method} />
                </span>
                {chosenByTenants.has(method) ? (
                  <span className="text-muted-foreground ml-auto text-xs">{t("chosen")}</span>
                ) : null}
              </label>
            ))}
          </fieldset>
          {checked.includes("OTHER") ? (
            <div className="grid gap-1.5">
              <Label htmlFor={labelId}>{t("otherLabel")}</Label>
              <Input
                id={labelId}
                name="otherMethodLabel"
                required
                maxLength={OTHER_LABEL_MAX}
                defaultValue={view.otherMethodLabel ?? ""}
              />
            </div>
          ) : null}
          {removingChosen ? <Callout tone="info">{t("removal")}</Callout> : null}
          <p className="text-muted-foreground flex items-center gap-2 text-xs">
            <Scale aria-hidden className="size-4 shrink-0" />
            {t("noRequiredPostdated")}
          </p>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={pending || checked.length === 0}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
