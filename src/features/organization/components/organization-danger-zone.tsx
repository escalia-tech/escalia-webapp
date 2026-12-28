"use client";

import { useId, useState, useTransition } from "react";

import { Loader2Icon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, usePathname } from "@/i18n/navigation";

import { type ClosureOutcome, isNameTyped, type OrganizationClosure } from "../schemas/organization.schema";
import { closeOrganizationAction } from "../server/organization.actions";

type Step = "consequences" | "name";

export function reauthenticateHref(returnTo: string): `/${string}` {
  return `/login?reauthenticate=1&returnTo=${encodeURIComponent(returnTo)}`;
}

/** Each step of the closure, as the dialog shows it: what happens, then the name and the final button. */
function Consequences({
  closure,
  accepted,
  onAccept,
}: {
  closure: OrganizationClosure;
  accepted: boolean;
  onAccept: (next: boolean) => void;
}) {
  const t = useTranslations("organization.closure");
  const checkId = useId();
  return (
    <div className="grid gap-3 text-sm">
      <ul className="list-disc space-y-1 pl-5">
        <li>{t("consequences.members")}</li>
        <li>{t("consequences.renters", { days: closure.renterDays })}</li>
        <li>{t("consequences.messages")}</li>
        <li>{t("consequences.grace", { days: closure.graceDays })}</li>
        <li>{t("consequences.after")}</li>
      </ul>
      <p className="text-muted-foreground">
        {t("counts", {
          buildings: closure.counts.buildings,
          units: closure.counts.units,
          members: closure.counts.members,
          renters: closure.counts.renters,
          documents: closure.counts.documents,
        })}
      </p>
      <div className="flex items-start gap-2">
        <Checkbox id={checkId} checked={accepted} onCheckedChange={(next) => onAccept(next === true)} />
        <Label htmlFor={checkId} className="leading-snug font-normal">
          {t("understood", { days: closure.graceDays })}
        </Label>
      </div>
    </div>
  );
}

/**
 * FR-PORT-07: Settings → Organization, "Zone de danger". The owner sees what closing does and what still stops it;
 * the dialog then asks to read the consequences, to type the organization's exact name, and to confirm in red.
 */
export function OrganizationDangerZone({
  closure,
  name,
  owner,
}: {
  closure: OrganizationClosure;
  name: string;
  owner: boolean;
}) {
  const t = useTranslations("organization.closure");
  const pathname = usePathname();
  const nameId = useId();
  const [step, setStep] = useState<Step | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ClosureOutcome | undefined>(undefined);
  const blocked = closure.blockers.length > 0;

  const open = () => {
    setAccepted(false);
    setTyped("");
    setOutcome(undefined);
    setStep("consequences");
  };
  const confirm = () =>
    start(async () => {
      const result = await closeOrganizationAction(typed);
      setOutcome(result);
      setStep(null);
    });

  return (
    <section id="danger-zone" aria-labelledby="organization-danger-zone" className="scroll-mt-24">
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle id="organization-danger-zone" className="text-destructive flex items-center gap-2">
            <TriangleAlertIcon aria-hidden className="size-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description", { days: closure.graceDays })}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {owner ? null : <Callout tone="info">{t("ownerOnly")}</Callout>}
          {owner && !closure.available ? <Callout tone="info">{t("unavailable")}</Callout> : null}
          {closure.available && blocked ? (
            <Callout tone="warning" title={t("blockedTitle")}>
              <ul className="list-disc space-y-1 pl-5">
                {closure.blockers.map((blocker) => (
                  <li key={blocker.code}>
                    {t(`blockers.${blocker.code}`, { count: blocker.items.length })}
                    {blocker.items.length > 0 ? (
                      <ul className="mt-1 list-none space-y-0.5 pl-0">
                        {blocker.items.map((item) => (
                          <li key={item.id}>
                            <Link className="underline" href={`/leases/${item.id}`}>
                              {item.label || t("leaseFallback")}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-2">{t("blockedHelp")}</p>
            </Callout>
          ) : null}
          {outcome?.status === "reauthenticate" ? (
            <Callout tone="info" role="alert">
              <span>{t("reauthenticate")} </span>
              <Link className="font-medium underline" href={reauthenticateHref(pathname)}>
                {t("reauthenticateAction")}
              </Link>
            </Callout>
          ) : null}
          {outcome?.status === "refused" ? (
            <Callout tone="danger" role="alert">
              {outcome.message ?? t("refused")}
            </Callout>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <div className="grid gap-0.5">
              <span className="text-sm font-medium">{t("closeTitle")}</span>
              <span className="text-muted-foreground text-sm">{t("closeHint", { days: closure.graceDays })}</span>
            </div>
            {owner ? (
              <Button type="button" variant="destructive" onClick={open} disabled={!closure.canClose || pending}>
                {t("close")}
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={step !== null} onOpenChange={(next) => (next ? null : setStep(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dialogTitle", { name })}</AlertDialogTitle>
            <AlertDialogDescription>{t(step === "name" ? "stepName" : "stepConsequences")}</AlertDialogDescription>
          </AlertDialogHeader>
          {step === "consequences" ? (
            <Consequences closure={closure} accepted={accepted} onAccept={setAccepted} />
          ) : (
            <div className="grid gap-2">
              <Label htmlFor={nameId}>{t("typeName", { name })}</Label>
              <Input
                id={nameId}
                value={typed}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setTyped(event.target.value)}
              />
              <p className="text-muted-foreground text-xs">{t("recentSignIn")}</p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
            {step === "consequences" ? (
              <Button type="button" variant="outline" onClick={() => setStep("name")} disabled={!accepted}>
                {t("continue")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                onClick={confirm}
                disabled={!isNameTyped(typed, name) || pending}
              >
                {pending ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
                {t("confirm")}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
