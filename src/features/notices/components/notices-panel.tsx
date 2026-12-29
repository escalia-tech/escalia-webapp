"use client";

import { useId, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { TIME_ZONE } from "@/lib/format";

import {
  BODY_MAX,
  type BuildingNotice,
  INSTRUCTIONS_MAX,
  NOTICE_TYPES,
  type NoticeOutcome,
  noticeProblem,
  TITLE_MAX,
} from "../schemas/notices.schema";
import {
  cancelNoticeAction,
  correctNoticeAction,
  pinNoticeAction,
  publishNoticeAction,
} from "../server/notices.actions";

type Unit = { id: string; label: string };

function Correction({ notice, onOutcome }: { notice: BuildingNotice; onOutcome: (outcome: NoticeOutcome) => void }) {
  const t = useTranslations("notices");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t("correct")}
      </Button>
    );
  }
  return (
    <form
      className="grid gap-2"
      action={(data) =>
        start(async () => {
          const outcome = await correctNoticeAction(notice.id, data);
          onOutcome(outcome);
          if (outcome.status === "done") setOpen(false);
        })
      }
    >
      <Input name="title" defaultValue={notice.title} maxLength={TITLE_MAX} required aria-label={t("form.title")} />
      <Textarea
        name="body"
        defaultValue={notice.body}
        maxLength={BODY_MAX}
        required
        rows={4}
        aria-label={t("form.body")}
      />
      <Textarea
        name="instructions"
        defaultValue={notice.instructions ?? ""}
        maxLength={INSTRUCTIONS_MAX}
        rows={2}
        aria-label={t("form.instructions")}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" pending={pending}>
          {t("saveCorrection")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}

function Row({ notice, onOutcome }: { notice: BuildingNotice; onOutcome: (outcome: NoticeOutcome) => void }) {
  const t = useTranslations("notices");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const when = notice.publishedAt ?? notice.publishAt;
  const live = notice.status !== "CANCELLED";
  return (
    <li className="grid gap-2 rounded-md border p-3 text-sm" data-testid="building-notice">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{notice.title}</span>
        <Badge variant="outline">{t(`types.${notice.type}`)}</Badge>
        {notice.urgent ? <Badge variant="destructive">{t("urgent")}</Badge> : null}
        {notice.pinned ? <Badge variant="secondary">{t("pinned")}</Badge> : null}
        <Badge variant="outline">{t(`status.${notice.status}`)}</Badge>
      </div>
      <p className="whitespace-pre-wrap">{notice.body}</p>
      {notice.instructions ? <p className="text-muted-foreground">{notice.instructions}</p> : null}
      {when ? (
        <span className="text-muted-foreground text-xs">
          {format.dateTime(new Date(when), { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE })}
        </span>
      ) : null}
      {notice.status === "PUBLISHED" ? (
        <span className="text-muted-foreground text-xs">
          {t("readCount", { read: notice.readCount, total: notice.recipientCount })}
        </span>
      ) : null}
      {notice.corrections.map((one) => (
        <p key={one.id} className="bg-muted rounded-md p-2 text-xs">
          <span className="font-medium">{t("correction")}</span> {one.title}. {one.body}
        </p>
      ))}
      {live ? (
        <div className="flex flex-wrap gap-2">
          {notice.status === "PUBLISHED" ? <Correction notice={notice} onOutcome={onOutcome} /> : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => onOutcome(await pinNoticeAction(notice.id, !notice.pinned)))}
          >
            {notice.pinned ? t("unpin") : t("pin")}
          </Button>
          <ConfirmAction
            trigger={
              <Button type="button" size="sm" variant="ghost" disabled={pending}>
                {t("cancel")}
              </Button>
            }
            title={t("cancelConfirm.title", { title: notice.title })}
            description={t("cancelConfirm.description")}
            confirmLabel={t("cancelConfirm.action")}
            destructive
            onConfirm={() => start(async () => onOutcome(await cancelNoticeAction(notice.id)))}
          />
        </div>
      ) : null}
    </li>
  );
}

function PublishForm({
  buildingId,
  units,
  onOutcome,
}: {
  buildingId: string;
  units: Unit[];
  onOutcome: (o: NoticeOutcome) => void;
}) {
  const t = useTranslations("notices");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [type, setType] = useState("GENERAL");
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <div>
        <Button type="button" onClick={() => setOpen(true)}>
          {t("publish")}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="grid gap-3"
      action={(data) =>
        start(async () => {
          const outcome = await publishNoticeAction(buildingId, chosen, data);
          onOutcome(outcome);
          if (outcome.status === "done") {
            setOpen(false);
            setChosen([]);
            setType("GENERAL");
          }
        })
      }
    >
      <label htmlFor={`${id}-type`} className="text-sm">
        {t("form.type")}
      </label>
      <NativeSelect id={`${id}-type`} name="type" value={type} onChange={(event) => setType(event.target.value)}>
        {NOTICE_TYPES.map((type) => (
          <option key={type} value={type}>
            {t(`types.${type}`)}
          </option>
        ))}
      </NativeSelect>
      {type === "WORKS" ? <LegalDisclaimer variant="draft" /> : null}
      <label htmlFor={`${id}-title`} className="text-sm">
        {t("form.title")}
      </label>
      <Input id={`${id}-title`} name="title" maxLength={TITLE_MAX} required />
      <label htmlFor={`${id}-body`} className="text-sm">
        {t("form.body")}
      </label>
      <Textarea id={`${id}-body`} name="body" maxLength={BODY_MAX} required rows={5} />
      <label htmlFor={`${id}-instructions`} className="text-sm">
        {t("form.instructions")}
      </label>
      <Textarea id={`${id}-instructions`} name="instructions" maxLength={INSTRUCTIONS_MAX} rows={2} />
      <details className="grid gap-2 text-sm">
        <summary className="cursor-pointer">{t("form.english")}</summary>
        <Input name="titleEn" maxLength={TITLE_MAX} aria-label={t("form.titleEn")} placeholder={t("form.titleEn")} />
        <Textarea
          name="bodyEn"
          maxLength={BODY_MAX}
          rows={4}
          aria-label={t("form.bodyEn")}
          placeholder={t("form.bodyEn")}
        />
        <Textarea
          name="instructionsEn"
          maxLength={INSTRUCTIONS_MAX}
          rows={2}
          aria-label={t("form.instructionsEn")}
          placeholder={t("form.instructionsEn")}
        />
      </details>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-periodStart`}>{t("form.periodStart")}</label>
          <Input id={`${id}-periodStart`} type="datetime-local" name="periodStart" />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-periodEnd`}>{t("form.periodEnd")}</label>
          <Input id={`${id}-periodEnd`} type="datetime-local" name="periodEnd" />
        </div>
      </div>
      <div className="grid gap-1 text-sm">
        <label htmlFor={`${id}-publishAt`}>{t("form.publishAt")}</label>
        <Input id={`${id}-publishAt`} type="datetime-local" name="publishAt" />
        <span className="text-muted-foreground text-xs">{t("form.publishAtHint")}</span>
      </div>
      <div className="grid gap-1 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="entryRequired" />
          {t("form.entryRequired")}
        </label>
        <span className="text-muted-foreground text-xs">{t("form.entryRequiredHint")}</span>
      </div>
      {units.length > 0 ? (
        <fieldset className="grid gap-1 text-sm">
          <legend>{t("form.units")}</legend>
          <span className="text-muted-foreground text-xs">{t("form.unitsHint")}</span>
          <div className="flex flex-wrap gap-3">
            {units.map((unit) => (
              <label key={unit.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={chosen.includes(unit.id)}
                  onChange={(event) =>
                    setChosen(event.target.checked ? [...chosen, unit.id] : chosen.filter((one) => one !== unit.id))
                  }
                />
                {unit.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" name="urgent" />
          {t("urgent")}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" name="pinned" />
          {t("pinned")}
        </label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          {t("send")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}

/**
 * FR-COM-03: "Avis de l'immeuble", a card of the building overview where the landlord tells the tenants of the whole
 * building or of some units, corrects, cancels or pins a notice, and sees who opened it.
 */
export function NoticesPanel({
  buildingId,
  notices,
  units,
}: {
  buildingId: string;
  notices: BuildingNotice[];
  units: Unit[];
}) {
  const t = useTranslations("notices");
  const [problem, setProblem] = useState<string>();
  const onOutcome = (outcome: NoticeOutcome) => setProblem(noticeProblem(outcome));
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {problem === "selfHelp" ? <SelfHelpBlocked /> : null}
        {problem && problem !== "selfHelp" ? (
          <Callout tone="danger">{t(`problems.${problem}` as never)}</Callout>
        ) : null}
        {notices.length === 0 ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
        {notices.length > 0 ? (
          <ul className="grid gap-2">
            {notices.map((notice) => (
              <Row key={notice.id} notice={notice} onOutcome={onOutcome} />
            ))}
          </ul>
        ) : null}
        <PublishForm buildingId={buildingId} units={units} onOutcome={onOutcome} />
      </CardContent>
    </Card>
  );
}
