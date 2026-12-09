"use client";

import { useId, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { NOTE_MAX } from "../schemas/rental-record.schema";
import { annotateMonthAction } from "../server/rental-record.actions";

/** BR-4: the tenant explains a month in their own words ("délai de dépôt de la banque"); shown on the PDF with it. */
export function MonthNote({ leaseId, month, note }: { leaseId: string; month: string; note: string | null }) {
  const t = useTranslations("leases.record.note");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [failed, setFailed] = useState<string | undefined>(undefined);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const outcome = await annotateMonthAction(leaseId, month, text);
      if (outcome.status === "done") {
        setFailed(undefined);
        setOpen(false);
      } else {
        setFailed(outcome.status === "invalid" ? t(`invalid.${outcome.reason}`) : (outcome.message ?? t("refused")));
      }
    });
  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {note ? <span className="text-muted-foreground text-xs italic">« {note} »</span> : null}
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
          {note ? t("edit") : t("add")}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="sr-only">
        {t("label")}
      </label>
      <Textarea
        id={id}
        value={text}
        maxLength={NOTE_MAX}
        rows={2}
        onChange={(event) => setText(event.target.value)}
        placeholder={t("placeholder")}
      />
      <p className="text-muted-foreground text-xs">{t("count", { used: text.length, max: NOTE_MAX })}</p>
      {failed ? (
        <p role="alert" className="text-destructive text-xs">
          {failed}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={save}>
          {t("save")}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
