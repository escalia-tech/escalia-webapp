"use client";

import { useState, useTransition } from "react";

import { ChevronDown } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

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
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { Entries, LandlordNotice, MajorWork, UrgentEntry } from "../schemas/entries.schema";
import { refusalMessage, type ShowingOutcome, showingProblem, TIME_ZONE } from "../schemas/showings.schema";
import { cancelNoticeAction } from "../server/entries.actions";
import { MajorWorkDialog, NoticeDialog, UrgentDialog } from "./entry-forms";

type Kind = "notice" | "urgent" | "works";

function NoticeRow({ notice, onOutcome }: { notice: LandlordNotice; onOutcome: (outcome: ShowingOutcome) => void }) {
  const t = useTranslations("showings.entries");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const cancelled = notice.state === "CANCELLED";
  return (
    <li className="grid gap-1.5 rounded-md border p-3 text-sm" data-testid="landlord-entry-notice">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{notice.reason}</span>
          <Badge variant="outline">{t(`type.${notice.type}`)}</Badge>
          <Badge variant={notice.state === "SENT" ? "default" : "secondary"}>{t(`state.${notice.state}`)}</Badge>
        </span>
        {cancelled ? null : (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm(true)}>
            {t("cancelNotice.action")}
          </Button>
        )}
      </div>
      <ul className="text-muted-foreground tabular-nums">
        {notice.windows.map((window) => (
          <li key={window.start}>
            {format.dateTime(new Date(window.start), { dateStyle: "full", timeStyle: "short", timeZone: TIME_ZONE })}
            {" – "}
            {format.dateTime(new Date(window.end), { timeStyle: "short", timeZone: TIME_ZONE })}
          </li>
        ))}
      </ul>
      {cancelled ? null : (
        <p className="text-muted-foreground text-xs">
          {t("answered", { acknowledged: notice.acknowledged, recipients: notice.recipients })}
          {notice.agreementFor.length > 0 ? ` ${t("agreed", { agreed: notice.agreed, tenants: notice.tenants })}` : ""}
        </p>
      )}
      {notice.proposals.map((proposal) => (
        <Callout key={`${proposal.proposedAt}-${proposal.from}`} tone="info">
          {t("proposal", { from: proposal.from, message: proposal.message })}
        </Callout>
      ))}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cancelNotice.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("cancelNotice.body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancelNotice.keep")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => start(async () => onOutcome(await cancelNoticeAction(notice.id)))}
            >
              {t("cancelNotice.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function UrgentRow({ entry }: { entry: UrgentEntry }) {
  const t = useTranslations("showings.entries");
  const format = useFormatter();
  return (
    <li className="grid gap-1 rounded-md border p-3 text-sm" data-testid="urgent-entry">
      <span className="font-medium">
        {format.dateTime(new Date(entry.occurredAt), { dateStyle: "long", timeStyle: "short", timeZone: TIME_ZONE })}
      </span>
      <span>{entry.reason}</span>
      <span className="text-muted-foreground">{entry.actions}</span>
      <span className="text-muted-foreground text-xs">{t("recipients", { count: entry.recipients })}</span>
      {entry.warnings.includes("PATTERN") ? <Callout tone="warning">{t("urgent.pattern")}</Callout> : null}
    </li>
  );
}

function WorkRow({ work }: { work: MajorWork }) {
  const t = useTranslations("showings.entries");
  const format = useFormatter();
  return (
    <li className="grid gap-1 rounded-md border p-3 text-sm" data-testid="major-work-notice">
      <span className="font-medium">{work.nature}</span>
      <span className="text-muted-foreground tabular-nums">
        {t("works.starts", {
          date: format.dateTime(new Date(`${work.startDate}T12:00:00`), { dateStyle: "long" }),
          days: work.expectedDays,
        })}{" "}
        · {t("works.evacuation", { days: work.evacuationDays })}
      </span>
      <span className="text-muted-foreground text-xs">{t("recipients", { count: work.recipients })}</span>
      {work.registeredMailRecommended ? <Callout tone="info">{t("works.registered")}</Callout> : null}
    </li>
  );
}

function Section({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) {
  if (empty) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="grid gap-2">{children}</ul>
    </section>
  );
}

/**
 * FR-MNT-04 "Accès au logement", a card of the unit's Occupants tab (no new tab or menu item): one "Nouvelle entrée"
 * menu opens the right dialog (notice, urgent entry, major work), and what was sent is listed below it.
 */
export function EntriesCard({ unitId, entries }: { unitId: string; entries: Entries }) {
  const t = useTranslations("showings.entries");
  const [open, setOpen] = useState<Kind>();
  const [problem, setProblem] = useState<ShowingOutcome>();
  const key = problem ? showingProblem(problem) : undefined;
  const { notices, urgent, works } = entries;
  const unavailable = notices === undefined || urgent === undefined || works === undefined;
  const nothing = (notices?.length ?? 0) + (urgent?.length ?? 0) + (works?.length ?? 0) === 0;
  const close = (kind: Kind) => (value: boolean) => setOpen(value ? kind : undefined);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline">
              {t("new")} <ChevronDown aria-hidden className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setOpen("notice")}>{t("menu.notice")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setOpen("urgent")}>{t("menu.urgent")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setOpen("works")}>{t("menu.works")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent className="grid gap-4">
        {unavailable ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {key ? (
          <Callout tone="danger" role="alert">
            {refusalMessage(problem as ShowingOutcome) ?? key}
          </Callout>
        ) : null}
        {!unavailable && nothing ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
        <Section title={t("section.notices")} empty={(notices?.length ?? 0) === 0}>
          {notices?.map((notice) => (
            <NoticeRow key={notice.id} notice={notice} onOutcome={setProblem} />
          ))}
        </Section>
        <Section title={t("section.urgent")} empty={(urgent?.length ?? 0) === 0}>
          {urgent?.map((entry) => (
            <UrgentRow key={entry.id} entry={entry} />
          ))}
        </Section>
        <Section title={t("section.works")} empty={(works?.length ?? 0) === 0}>
          {works?.map((work) => (
            <WorkRow key={work.id} work={work} />
          ))}
        </Section>
        <NoticeDialog unitId={unitId} open={open === "notice"} onOpenChange={close("notice")} />
        <UrgentDialog unitId={unitId} open={open === "urgent"} onOpenChange={close("urgent")} />
        <MajorWorkDialog unitId={unitId} open={open === "works"} onOpenChange={close("works")} />
      </CardContent>
    </Card>
  );
}
