"use client";

import { useId, useState, useTransition } from "react";

import { BadgeCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";

import type { DepositEmail, Outcome } from "../schemas/rent-payments.schema";
import { setDepositEmailAction, verifyDepositEmailAction } from "../server/rent-payments.actions";
import { Day, useProblem } from "./shared";

/**
 * FR-TEN-02 BR-2: "Virements Interac". The address where the organization receives the rent counts only once the
 * code sent to it is entered, inline, without leaving the page. Changing it tells every tenant.
 */
export function DepositEmailSettings({ deposit }: { deposit: DepositEmail }) {
  const t = useTranslations("payments.depositEmail");
  const problem = useProblem();
  const router = useRouter();
  const ids = { email: useId(), autodeposit: useId(), code: useId() };
  const [editing, setEditing] = useState(!deposit.email && !deposit.pendingEmail);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string }>();
  const [pending, start] = useTransition();
  const after = (outcome: Outcome, text: string, next?: () => void) => {
    if (outcome.status === "done") {
      setMessage({ tone: "success", text });
      next?.();
      router.refresh();
    } else {
      setMessage({ tone: "danger", text: problem(outcome) ?? "" });
    }
  };
  const waiting = deposit.pendingEmail && !editing;
  return (
    <section aria-labelledby="deposit-email-title" className="grid gap-3">
      <div className="grid gap-1">
        <h3 id="deposit-email-title" className="text-sm font-semibold">
          {t("title")}
        </h3>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>
      <div aria-live="polite">{message ? <Callout tone={message.tone}>{message.text}</Callout> : null}</div>

      {deposit.email && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <div className="grid gap-0.5">
            <span className="flex items-center gap-2 font-medium">
              {deposit.email}
              {deposit.verifiedAt ? (
                <BadgeCheck aria-label={t("verified")} className="text-success-foreground size-4" />
              ) : null}
            </span>
            <span className="text-muted-foreground text-xs">
              {deposit.autodepositDeclared ? t("autodepositOn") : t("autodepositOff")}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            {t("change")}
          </Button>
        </div>
      ) : null}
      {deposit.previousEmail && deposit.previousUntil ? (
        <p className="text-muted-foreground text-xs">
          {t.rich("previous", { email: deposit.previousEmail, date: () => <Day day={deposit.previousUntil ?? ""} /> })}
        </p>
      ) : null}

      {waiting ? (
        <form
          className="grid gap-2 rounded-md border p-3"
          action={(form) => start(async () => after(await verifyDepositEmailAction(form), t("verifiedDone")))}
        >
          <Label htmlFor={ids.code}>{t("codeLabel", { email: deposit.pendingEmail ?? "" })}</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={ids.code}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              className="w-32 font-mono tracking-widest"
            />
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {t("verify")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(true)}>
              {t("otherAddress")}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">{t("codeHelp")}</p>
        </form>
      ) : null}

      {editing ? (
        <form
          className="grid gap-3 rounded-md border p-3"
          action={(form) =>
            start(async () => after(await setDepositEmailAction(form), t("codeSent"), () => setEditing(false)))
          }
        >
          <div className="grid gap-2">
            <Label htmlFor={ids.email}>{t("emailLabel")}</Label>
            <Input
              id={ids.email}
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={deposit.pendingEmail ?? deposit.email ?? ""}
              className="max-w-sm"
            />
            <p className="text-muted-foreground text-xs">{t("emailHelp")}</p>
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id={ids.autodeposit} name="autodepositDeclared" defaultChecked={deposit.autodepositDeclared} />
            <div className="grid gap-0.5">
              <Label htmlFor={ids.autodeposit}>{t("autodeposit")}</Label>
              <p className="text-muted-foreground text-xs">{t("autodepositHelp")}</p>
            </div>
          </div>
          {deposit.email ? <Callout tone="warning">{t("changeWarning")}</Callout> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {t("send")}
            </Button>
            {deposit.email || deposit.pendingEmail ? (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {t("cancel")}
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
