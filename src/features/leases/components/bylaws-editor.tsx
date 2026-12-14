"use client";

import { useActionState, useState } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { useKeptForm } from "@/components/forms/kept-form";
import { LegalChip } from "@/components/legal/legal-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import {
  BYLAWS_MAX,
  type BylawsSaved,
  type BylawsTemplate,
  type BylawsVersion,
  NOTE_MAX,
  placeholdersOf,
} from "../schemas/bylaws.schema";
import { type BylawsFormState, saveBylawsAction } from "../server/bylaws.actions";

const AREA = "border-input bg-background rounded-md border p-2 text-sm";

function Warnings({ saved }: { saved: BylawsSaved | undefined }) {
  const t = useTranslations("leases");
  const english = useLocale().startsWith("en");
  const pick = (text: { fr: string; en: string }) => (english ? text.en : text.fr);
  if (!saved || saved.findings.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label={t("bylaws.findings")}>
      {saved.findings.map((finding) => (
        <li key={finding.ruleKey}>
          <Callout tone="warning">
            <strong>{pick(finding.title)}</strong> {pick(finding.sentence)}
            {finding.alternative ? <> {pick(finding.alternative)}</> : null}
            {finding.citation ? (
              <>
                {" "}
                <LegalChip
                  citation={finding.citation}
                  title={pick(finding.title)}
                  sentence={pick(finding.sentence)}
                  alternative={finding.alternative ? pick(finding.alternative) : null}
                  ruleKey={finding.ruleKey}
                  audience="LANDLORD"
                />
              </>
            ) : null}
          </Callout>
        </li>
      ))}
    </ul>
  );
}

function Outcome({ state }: { state: BylawsFormState }) {
  const t = useTranslations("leases");
  if (!state) return null;
  if (state.status === "invalid") return <FormAlert of={state}>{t(`bylaws.invalid.${state.reason}`)}</FormAlert>;
  if (state.status === "refused") {
    return (
      <FormAlert of={state}>{state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}</FormAlert>
    );
  }
  return <SuccessToast message={t("bylaws.saved", { version: state.saved?.version.version ?? 0 })} of={state} />;
}

/** FR-LEASE-03: each save is a new version; the one in force is attached to the leases drafted after it. */
export function BylawsEditor({
  buildingId,
  current,
  template,
}: {
  buildingId: string;
  current: BylawsVersion | undefined;
  template: BylawsTemplate | undefined;
}) {
  const t = useTranslations("leases");
  const [text, setText] = useState(current?.text ?? "");
  const [textEn, setTextEn] = useState(current?.textEn ?? "");
  const [templateVersion, setTemplateVersion] = useState("");
  const left = templateVersion === "" ? [] : placeholdersOf(text, textEn);
  const [state, action, pending] = useActionState<BylawsFormState, FormData>(
    saveBylawsAction.bind(null, buildingId),
    undefined,
  );
  const kept = useKeptForm(action, state);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("bylaws.edit")}</CardTitle>
        <CardDescription>{t("bylaws.editHelp")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-4">
          {template ? (
            <div className="grid gap-2 rounded-md border p-3">
              {template.preliminary ? <Callout tone="warning">{t("bylaws.template.draft")}</Callout> : null}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setText(template.text);
                    setTextEn(template.textEn);
                    setTemplateVersion(template.version);
                  }}
                >
                  {t("bylaws.template.start")}
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">{t("bylaws.template.help")}</p>
            </div>
          ) : null}
          <input type="hidden" name="templateVersion" value={templateVersion} />
          <label className="grid gap-1 text-sm">
            {t("bylaws.text")}
            <textarea
              name="text"
              required
              rows={10}
              maxLength={BYLAWS_MAX}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={AREA}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {t("bylaws.textEn")}
            <textarea
              name="textEn"
              rows={6}
              maxLength={BYLAWS_MAX}
              value={textEn}
              onChange={(event) => setTextEn(event.target.value)}
              className={AREA}
            />
            <span className="text-muted-foreground text-xs">{t("bylaws.textEnHelp")}</span>
          </label>
          <label className="grid gap-1 text-sm">
            {t("bylaws.note")}
            <input
              name="changeNote"
              maxLength={NOTE_MAX}
              className="border-input bg-background h-(--control-height) rounded-md border px-2 text-sm"
            />
          </label>
          {left.length > 0 ? (
            <div role="status" className="grid gap-1">
              <p className="text-sm font-medium">{t("bylaws.template.left", { count: left.length })}</p>
              <ul className="flex flex-wrap gap-1">
                {left.map((name) => (
                  <li key={name} className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs text-amber-900">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Warnings saved={state?.status === "saved" ? state.saved : undefined} />
          <Outcome state={state} />
          <div>
            <Button type="submit" pending={pending}>
              {t("bylaws.save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** The versions of the by-laws, newest first, each with its PDF. */
export function BylawsVersions({ buildingId, versions }: { buildingId: string; versions: BylawsVersion[] }) {
  const t = useTranslations("leases");
  const format = useFormatter();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("bylaws.versions")}</CardTitle>
      </CardHeader>
      <CardContent>
        {versions.length === 0 ? <p className="text-muted-foreground text-sm">{t("bylaws.none")}</p> : null}
        <ul className="grid gap-2 text-sm">
          {versions.map((one) => (
            <li key={one.version} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {t("bylaws.version", { version: one.version })} ·{" "}
                {format.dateTime(new Date(one.createdAt), { dateStyle: "medium" })}
                {one.active ? <strong> · {t("bylaws.inForce")}</strong> : null}
                {one.changeNote ? <span className="text-muted-foreground"> · {one.changeNote}</span> : null}
              </span>
              <a
                className="underline"
                href={`/api/bff/bylaws/pdf?buildingId=${buildingId}&version=${one.version}`}
                target="_blank"
                rel="noreferrer"
              >
                {t("bylaws.pdf")}
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
