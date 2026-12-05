"use client";

import { useId, useState, useTransition } from "react";

import { Scale } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_METHODS, type PaymentMethod } from "@/features/rent-payments/schemas/rent-payments.schema";

import { NOTE_MAX, pendingOf, type TenantPaymentMethod } from "../schemas/payment-methods.schema";
import {
  answerPaymentMethodRequestAction,
  choosePaymentMethodAction,
  requestPaymentMethodAction,
} from "../server/payment-methods.actions";
import type { MethodOutcome } from "../server/payment-methods.service";
import { MethodName, RequestBadge, useMethodProblem } from "./shared";

/**
 * FR-TEN-03: "Mode de paiement" on the tenant's rent card. How they pay today, the change in one dialog, and the
 * landlord's request to remove their method, which waits for their answer (BR-8).
 */
export function TenantPaymentMethodRow({ leaseId, view }: { leaseId: string; view: TenantPaymentMethod }) {
  const t = useTranslations("payments.methods.tenant");
  const [open, setOpen] = useState(false);
  const removals = pendingOf(view.requests).filter((one) => one.kind === "REMOVE_METHOD");
  return (
    <section aria-labelledby="tenant-payment-method" className="grid gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 id="tenant-payment-method" className="text-muted-foreground text-sm">
            {t("title")}
          </h3>
          <p className="font-medium">
            <MethodName method={view.method} otherLabel={view.otherMethodLabel} />
            {view.chosen ? null : <span className="text-muted-foreground text-sm font-normal"> · {t("default")}</span>}
            {view.postdatedChequesVoluntary ? (
              <span className="text-muted-foreground text-sm font-normal"> · {t("postdatedOn")}</span>
            ) : null}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          {t("change")}
        </Button>
      </div>
      {removals.map((request) => (
        <RemovalAnswer key={request.id} leaseId={leaseId} requestId={request.id} method={request.method} />
      ))}
      {view.method === "CASH" ? <Callout tone="info">{t("cash")}</Callout> : null}
      <ChoiceDialog leaseId={leaseId} view={view} open={open} onOpenChange={setOpen} />
    </section>
  );
}

/** BR-8: nothing changes before the tenant agrees (AC-5). */
function RemovalAnswer({ leaseId, requestId, method }: { leaseId: string; requestId: string; method: PaymentMethod }) {
  const t = useTranslations("payments.methods.tenant.removal");
  const tMethod = useTranslations("payments.signal.methods");
  const problem = useMethodProblem();
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const answer = (accept: boolean) =>
    start(async () => {
      const form = new FormData();
      form.set("accept", String(accept));
      setError(problem(await answerPaymentMethodRequestAction(leaseId, requestId, form)));
    });
  return (
    <Callout tone="warning" role="status" title={t("title", { method: tMethod(method) })}>
      <div className="grid gap-2">
        <p>{t("body")}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={() => answer(true)}>
            {t("accept")}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => answer(false)}>
            {t("decline")}
          </Button>
        </div>
        {error ? <p className="text-destructive text-sm">{error}</p> : null}
      </div>
    </Callout>
  );
}

function ChoiceDialog({
  leaseId,
  view,
  open,
  onOpenChange,
}: {
  leaseId: string;
  view: TenantPaymentMethod;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("payments.methods.tenant");
  const problem = useMethodProblem();
  const [selected, setSelected] = useState<PaymentMethod>(view.method);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const postdatedId = useId();
  const submit = (form: FormData) =>
    start(async () => {
      const outcome: MethodOutcome = await choosePaymentMethodAction(leaseId, form);
      const said = problem(outcome);
      setError(said);
      if (!said) onOpenChange(false);
    });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("question")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form action={submit} className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="sr-only">{t("question")}</legend>
            {view.accepted.map((method) => (
              <label
                key={method}
                className="has-[:checked]:border-primary has-[:checked]:bg-primary/5 flex cursor-pointer items-center gap-3 rounded-md border p-3"
              >
                <input
                  type="radio"
                  name="method"
                  value={method}
                  checked={selected === method}
                  onChange={() => setSelected(method)}
                  className="accent-primary size-4"
                />
                <span className="font-medium">
                  <MethodName method={method} otherLabel={view.otherMethodLabel} />
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-muted-foreground flex items-center gap-2 text-xs">
            <Scale aria-hidden className="size-4 shrink-0" />
            {t("noRequiredPostdated")}
          </p>
          {view.chequeAccepted ? (
            <div className="grid gap-1 rounded-md border p-3">
              <div className="flex items-center gap-2">
                <input
                  id={postdatedId}
                  type="checkbox"
                  name="postdated"
                  defaultChecked={view.postdatedChequesVoluntary}
                  className="accent-primary size-4"
                />
                <Label htmlFor={postdatedId}>{t("postdated")}</Label>
              </div>
              <p className="text-muted-foreground text-sm">{t("postdatedHint")}</p>
            </div>
          ) : null}
          {selected === "CASH" ? <Callout tone="info">{t("cash")}</Callout> : null}
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
        <AskAnother leaseId={leaseId} view={view} />
      </DialogContent>
    </Dialog>
  );
}

/** BR-5: "Demander à votre locateur d'accepter un autre mode de paiement". */
function AskAnother({ leaseId, view }: { leaseId: string; view: TenantPaymentMethod }) {
  const t = useTranslations("payments.methods.tenant.ask");
  const problem = useMethodProblem();
  const others = PAYMENT_METHODS.filter((one) => !view.accepted.includes(one));
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const ids = { method: useId(), note: useId() };
  const mine = view.requests.filter((one) => one.kind === "ADD_METHOD");
  if (others.length === 0 && mine.length === 0) return null;
  return (
    <Collapsible className="grid gap-3 border-t pt-3">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="link" className="justify-start px-0">
          {t("open")}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-3">
        {others.length > 0 ? (
          <form
            action={(form) =>
              start(async () => {
                const said = problem(await requestPaymentMethodAction(leaseId, form));
                setError(said);
                setSent(!said);
              })
            }
            className="grid gap-3"
          >
            <div className="grid gap-1.5">
              <Label htmlFor={ids.method}>{t("method")}</Label>
              <NativeSelect id={ids.method} name="method" defaultValue={others[0]}>
                {others.map((one) => (
                  <option key={one} value={one}>
                    {t(`names.${one}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={ids.note}>{t("note")}</Label>
              <Textarea id={ids.note} name="note" maxLength={NOTE_MAX} rows={2} placeholder={t("notePlaceholder")} />
            </div>
            {error ? (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            ) : null}
            {sent ? (
              <Callout tone="success" role="status">
                {t("sent")}
              </Callout>
            ) : null}
            <Button type="submit" variant="outline" disabled={pending}>
              {t("submit")}
            </Button>
          </form>
        ) : null}
        {mine.length > 0 ? (
          <ul className="grid gap-2 text-sm">
            {mine.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-2">
                <MethodName method={request.method} otherLabel={request.note} />
                <RequestBadge state={request.state} />
                {request.reason ? <span className="text-muted-foreground">{request.reason}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}
