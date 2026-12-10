"use client";

import { useId, useState, useTransition } from "react";

import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, usePathname } from "@/i18n/navigation";
import { formatPropertyInstant } from "@/lib/dates";

import {
  type DataErasurePreview,
  ERASE_WORD,
  type ErasureOutcome,
  type ErasureReport,
  type ErasureScope,
  isWordTyped,
  type Kept,
  keptByCategory,
  knownCategory,
} from "../schemas/data-erasure.schema";
import { eraseMyDataAction } from "../server/data-erasure.actions";

const ZONE = "America/Toronto";

function reauthenticateHref(returnTo: string): `/${string}` {
  return `/login?reauthenticate=1&returnTo=${encodeURIComponent(returnTo)}`;
}

function CategoryName({ code }: { code: string }) {
  const t = useTranslations("settings.privacy.dataErasure.categories");
  const known = knownCategory(code);
  return <>{known ? t(known) : code}</>;
}

function KeptList({ kept }: { kept: Kept[] }) {
  const t = useTranslations("settings.privacy.dataErasure");
  const locale = useLocale();
  const lines = keptByCategory(kept);
  if (lines.length === 0) return null;
  return (
    <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
      {lines.map((line) => (
        <li key={line.category}>
          <CategoryName code={line.category} />
          {line.count > 1 ? ` (${line.count})` : null}
          {" — "}
          {line.until
            ? t("keptUntil", {
                when: new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
                  new Date(`${line.until}T00:00:00Z`),
                ),
              })
            : t("keptUntilLeaseEnds")}
        </li>
      ))}
    </ul>
  );
}

/** "Rapport d'effacement de vos données": what was anonymized now, what stays and until when. */
function Report({ report }: { report: ErasureReport }) {
  const t = useTranslations("settings.privacy.dataErasure");
  const locale = useLocale();
  return (
    <section aria-labelledby="erasure-report" className="space-y-2 rounded-md border p-3">
      <h2 id="erasure-report" className="text-sm font-semibold">
        {t("reportTitle")}
      </h2>
      <p className="text-muted-foreground text-sm">
        {t(report.scope === "ALL" ? "reportAll" : "reportOptional", {
          when: formatPropertyInstant(report.completedAt, locale, ZONE),
        })}
      </p>
      {report.anonymized.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {report.anonymized.map((item) => (
            <li key={item.category}>
              <CategoryName code={item.category} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">{t("reportNothing")}</p>
      )}
      {report.kept.length > 0 ? (
        <>
          <h3 className="text-sm font-medium">{t("reportKept")}</h3>
          <KeptList kept={report.kept} />
        </>
      ) : null}
      {report.accountClosed ? <Callout tone="info">{t("accountClosed")}</Callout> : null}
    </section>
  );
}

/** FR-TEN-07 BR-6: "Effacer mes données", explained first, then confirmed with a recent sign-in and the word EFFACER. */
export function DataErasureCard({ preview }: { preview: DataErasurePreview }) {
  const t = useTranslations("settings.privacy.dataErasure");
  const pathname = usePathname();
  const wordId = useId();
  const [scope, setScope] = useState<ErasureScope | null>(null);
  const [word, setWord] = useState("");
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ErasureOutcome | undefined>(undefined);
  const blocked = !preview.canEraseAll;
  const report = outcome?.status === "done" ? outcome.report : (preview.lastReport ?? null);
  const closed = outcome?.status === "done" && outcome.report.accountClosed;

  const open = (chosen: ErasureScope) => {
    setWord("");
    setOutcome(undefined);
    setScope(chosen);
  };
  const confirm = () =>
    start(async () => {
      if (!scope) return;
      const result = await eraseMyDataAction(word, scope);
      setOutcome(result);
      setScope(null);
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trash2Icon aria-hidden className="size-5" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("explanation")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {closed ? null : (
          <>
            {blocked ? (
              <Callout tone="warning">
                {preview.blockers.some((blocker) => blocker.code === "ACTIVE_LEASE")
                  ? t("activeLease")
                  : t("organizationMember")}
              </Callout>
            ) : null}
            {preview.kept.length > 0 ? (
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">{t("keptTitle")}</h2>
                <KeptList kept={preview.kept} />
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="destructive" onClick={() => open("ALL")} disabled={blocked || pending}>
                {t("eraseAll")}
              </Button>
              <Button type="button" variant="outline" onClick={() => open("OPTIONAL")} disabled={pending}>
                {t("eraseOptional")}
              </Button>
            </div>
            <p className="text-muted-foreground text-sm">{t("optionalHint")}</p>
          </>
        )}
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
        {report ? <Report report={report} /> : null}
        {closed ? (
          <Button asChild>
            <Link href="/">{t("leave")}</Link>
          </Button>
        ) : null}
      </CardContent>

      <AlertDialog open={scope !== null} onOpenChange={(next) => (next ? null : setScope(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(scope === "OPTIONAL" ? "confirmOptionalTitle" : "confirmAllTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(scope === "OPTIONAL" ? "confirmOptionalBody" : "confirmAllBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor={wordId}>{t("typeWord", { word: ERASE_WORD })}</Label>
            <Input
              id={wordId}
              value={word}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(event) => setWord(event.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={confirm} disabled={!isWordTyped(word) || pending}>
              {pending ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
              {t(scope === "OPTIONAL" ? "confirmOptional" : "confirmAll")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
