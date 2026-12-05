"use client";

import { useId, useState, useTransition } from "react";

import { BadgeCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, usePathname, useRouter } from "@/i18n/navigation";

import type { DepositEmail, Outcome } from "../schemas/rent-payments.schema";
import {
  removeBuildingDepositEmailAction,
  setDepositEmailAction,
  verifyDepositEmailAction,
} from "../server/rent-payments.actions";
import { Day, useProblem } from "./shared";

type Message = { tone: "success" | "danger"; text: string } | { tone: "reauthenticate" };

/** The sign-in page, asked to sign the person in again and bring them back here (FR-TEN-02: a recent sign-in). */
export function reauthenticateHref(returnTo: string): `/${string}` {
  return `/login?reauthenticate=1&returnTo=${encodeURIComponent(returnTo)}`;
}

/**
 * FR-TEN-02 BR-2: "Virements Interac". The address where the organization receives the rent counts only once the
 * code sent to it is entered, inline, without leaving the page. Changing it tells every tenant. On a building
 * (`building` given), the building may use its own address instead of the organization's, and go back to it.
 */
export function DepositEmailSettings({
  deposit,
  building,
}: {
  deposit: DepositEmail;
  building?: { id: string; organizationEmail: string | null | undefined };
}) {
  const t = useTranslations("payments.depositEmail");
  const problem = useProblem();
  const router = useRouter();
  const ids = { email: useId(), autodeposit: useId(), code: useId(), title: useId() };
  const own = Boolean(deposit.email || deposit.pendingEmail);
  const [editing, setEditing] = useState(!building && !own);
  const [message, setMessage] = useState<Message>();
  const [pending, start] = useTransition();
  const after = (outcome: Outcome, text: string, next?: () => void) => {
    if (outcome.status === "done") {
      setMessage({ tone: "success", text });
      next?.();
      router.refresh();
    } else if (outcome.status === "reauthenticate") {
      setMessage({ tone: "reauthenticate" });
    } else {
      setMessage({ tone: "danger", text: problem(outcome) ?? "" });
    }
  };
  const waiting = deposit.pendingEmail && !editing;
  return (
    <section aria-labelledby={ids.title} className="grid gap-3">
      <div className="grid gap-1">
        <h3 id={ids.title} className="text-sm font-semibold">
          {building ? t("buildingTitle") : t("title")}
        </h3>
        <p className="text-muted-foreground text-sm">{building ? t("buildingDescription") : t("description")}</p>
      </div>
      <div aria-live="polite">
        <Notice message={message} />
      </div>

      {building && !own && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <span className="text-sm">
            {building.organizationEmail
              ? t("usesOrganization", { email: building.organizationEmail })
              : t("noOrganization")}{" "}
            <Link className="underline" href="/settings/organization">
              {t("organizationLink")}
            </Link>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            {t("useOwn")}
          </Button>
        </div>
      ) : null}

      {deposit.email && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <div className="grid gap-0.5">
            {building ? <span className="text-muted-foreground text-xs">{t("ownAddress")}</span> : null}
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
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              {t("change")}
            </Button>
            {building ? (
              <RemoveOwn
                organizationEmail={building.organizationEmail}
                disabled={pending}
                onConfirm={() =>
                  start(async () => after(await removeBuildingDepositEmailAction(building.id), t("removed")))
                }
              />
            ) : null}
          </div>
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
          action={(form) =>
            start(async () => after(await verifyDepositEmailAction(form, building?.id), t("verifiedDone")))
          }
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
            start(async () =>
              after(await setDepositEmailAction(form, building?.id), t("codeSent"), () => setEditing(false)),
            )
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
          {building || deposit.email ? (
            <Callout tone="warning">{building ? t("changeWarningBuilding") : t("changeWarning")}</Callout>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {t("send")}
            </Button>
            {building || own ? (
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

/** What the last action said; a request for a recent sign-in comes with the way to sign in again. */
function Notice({ message }: { message: Message | undefined }) {
  const t = useTranslations("payments.depositEmail");
  const pathname = usePathname();
  if (!message) return null;
  if (message.tone !== "reauthenticate") return <Callout tone={message.tone}>{message.text}</Callout>;
  return (
    <Callout tone="warning">
      <span className="grid gap-2">
        <span>{t("reauthenticate")}</span>
        <span>
          <Button asChild size="sm">
            <Link href={reauthenticateHref(pathname)}>{t("reauthenticateAction")}</Link>
          </Button>
        </span>
      </span>
    </Callout>
  );
}

/** Going back to the organization's address tells the building's tenants, so it is confirmed first. */
function RemoveOwn({
  organizationEmail,
  disabled,
  onConfirm,
}: {
  organizationEmail: string | null | undefined;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const t = useTranslations("payments.depositEmail");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" disabled={disabled}>
          {t("removeOwn")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("removeConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {organizationEmail ? t("removeConfirmDescription", { email: organizationEmail }) : t("noOrganization")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t("removeConfirm")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** In the organization settings: the buildings that do not use the organization's address, each one a link. */
export function BuildingDepositEmails({ buildings }: { buildings: DepositEmail[] }) {
  const t = useTranslations("payments.depositEmail");
  if (buildings.length === 0) return null;
  return (
    <section aria-labelledby="building-deposit-emails" className="grid gap-2">
      <h4 id="building-deposit-emails" className="text-sm font-medium">
        {t("buildingsTitle")}
      </h4>
      <p className="text-muted-foreground text-xs">{t("buildingsHelp")}</p>
      <ul className="divide-y rounded-md border">
        {buildings.map((building) => (
          <li key={building.buildingId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <span className="grid gap-0.5">
              <span className="font-medium">{building.buildingName}</span>
              <span className="text-muted-foreground">
                {building.email ?? t("waitingCode", { email: building.pendingEmail ?? "" })}
              </span>
            </span>
            <Button asChild variant="outline" size="sm">
              <Link href={`/buildings/${building.buildingId}`}>{t("manage")}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
