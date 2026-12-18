"use client";

import { type ReactNode, useRef, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "@/i18n/navigation";

import {
  acceptance,
  boxAt,
  boxesOnPage,
  boxPercent,
  boxTone,
  checkQueue,
  type ExtractedField,
  fieldLabel,
  fieldStatusKey,
  fileContentHref,
  groupFields,
  type LeaseExtraction,
  lineTitleKey,
  nextToComplete,
  orderedFields,
  payMethods,
  REVIEW_GROUPS,
  reviewFailureKey,
  reviewPaths,
  shownPage,
  toComplete,
} from "../schemas/lease-batches.schema";
import { changeExtractedFieldAction } from "../server/lease-batches.actions";
import { FieldEditor } from "./lease-batch-actions";

/** The tab row wraps on a narrow screen: each tab keeps its own height instead of the row's (FR-PORT-03 section 7), and an inactive label keeps AA contrast on the muted row. */
const WRAPPED_TAB = "h-8 flex-none text-foreground/80";

const VERDICT_TONE = { MARK: "secondary", EMPTY: "destructive", UNSURE: "outline" } as const;

/** The outline of a value on the lease page: green when read, amber to look at, blue for the value in hand. */
const TONE = {
  current: "border-blue-600 bg-blue-500/15 border-[3px]",
  look: "border-amber-500 bg-amber-300/25 border-2",
  read: "border-green-600 bg-green-400/10 border-2",
} as const;

/**
 * The page of the lease beside the review (FR-PORT-03 section 7, Kevo 2026-12-18): every value read on it is outlined
 * where it was read, green when read, amber to look at, blue for the value in hand; a click on one opens its field.
 */
export function SourcePage({
  fileId,
  fields,
  current,
  label,
  onPick,
}: {
  fileId: string;
  fields: ExtractedField[];
  current: string | undefined;
  label: (path: string) => string;
  onPick: (path: string) => void;
}) {
  const t = useTranslations("imports.leases.reviewPane");
  const [size, setSize] = useState<{ page: number; width: number; height: number } | null>(null);
  const page = shownPage(fields, current);
  if (page === undefined) return <p className="text-muted-foreground text-sm">{t("sourceHint")}</p>;
  const loaded = size !== null && size.page === page ? size : undefined;
  const measure = (image: HTMLImageElement) => {
    if (size?.page === page && size.width === image.naturalWidth && size.height === image.naturalHeight) return;
    setSize({ page, width: image.naturalWidth, height: image.naturalHeight });
  };
  return (
    <figure className="grid gap-2">
      <figcaption className="text-muted-foreground text-xs">{t("sourcePage", { page })}</figcaption>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a mouse shortcut only; the field list and the check strip open every field from the keyboard (WCAG 2.5.8 equivalent control) */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above, the keyboard path is the field list */}
      <div
        className={`relative overflow-hidden rounded-md border bg-white ${loaded ? "cursor-pointer" : ""}`}
        onClick={(event) => {
          if (!loaded) return;
          const frame = event.currentTarget.getBoundingClientRect();
          const path = boxAt(fields, page, {
            x: ((event.clientX - frame.left) * loaded.width) / frame.width,
            y: ((event.clientY - frame.top) * loaded.height) / frame.height,
          });
          if (path) onPick(path);
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: a page rendered for this request, never optimized nor cached */}
        <img
          key={page}
          src={fileContentHref(fileId, page)}
          alt={t("sourceAlt", { page })}
          className="block h-auto w-full"
          // An image loaded before hydration fires no load event: it is measured as soon as it is mounted.
          ref={(image) => {
            if (image?.complete && image.naturalWidth > 0 && loaded === undefined) measure(image);
          }}
          onLoad={(event) => measure(event.currentTarget)}
        />
        {loaded
          ? boxesOnPage(fields, page).map((field) => {
              const tone = boxTone(field, current);
              return (
                <span
                  key={field.path}
                  aria-hidden="true"
                  title={label(field.path)}
                  data-testid={tone === "current" ? "source-box" : "source-outline"}
                  data-path={field.path}
                  data-tone={tone}
                  className={`pointer-events-none absolute rounded-sm ${TONE[tone]}`}
                  style={boxPercent(field.source, loaded)}
                />
              );
            })
          : null}
      </div>
      <p className="text-muted-foreground text-xs">{t("legend")}</p>
    </figure>
  );
}

/**
 * The check strip (Kevo 2026-12-18): where the landlord stands among the values left to look at, "Passer" to the next
 * one and "C'est bon, suivant" to keep the one in hand (the text typed, or the value read marked verified).
 */
function CheckStrip({
  fields,
  current,
  editable,
  pending,
  onSkip,
  onAccept,
  onSummary,
}: {
  fields: ExtractedField[];
  current: string | undefined;
  editable: boolean;
  pending: boolean;
  onSkip: () => void;
  onAccept: () => void;
  onSummary: () => void;
}) {
  const t = useTranslations("imports.leases.reviewPane.strip");
  const { queue, at, read } = checkQueue(fields, current);
  if (queue.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm dark:bg-green-950/30">
        <span className="flex-1">
          <strong>{t("done")}</strong> {t("read", { count: read })}
        </span>
        <Button type="button" size="sm" variant="outline" onClick={onSummary}>
          {t("toSummary")}
        </Button>
      </div>
    );
  }
  const percent = Math.round(((at + 1) * 100) / queue.length);
  return (
    <section
      aria-label={t("label")}
      data-testid="check-strip"
      className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm dark:bg-blue-950/30"
    >
      <div className="grid min-w-48 flex-1 gap-1">
        <span>
          <strong>{t("progress", { at: at + 1, total: queue.length })}</strong> · {t("read", { count: read })}
        </span>
        <span className="h-1.5 rounded-full bg-blue-100 dark:bg-blue-900" aria-hidden="true">
          <span className="block h-full rounded-full bg-green-600" style={{ width: `${percent}%` }} />
        </span>
      </div>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onSkip}>
        {t("skip")}
      </Button>
      {editable ? (
        <Button type="button" size="sm" disabled={pending} onClick={onAccept}>
          {t("accept")}
        </Button>
      ) : null}
    </section>
  );
}

/**
 * "Récapitulatif" (Kevo 2026-12-18): the lease as Escalia will create it, tab by tab, the values still to look at
 * marked, each a link back to its field; once the lease is created, its signature confirmation and opening balance.
 */
function LeaseSummary({
  fields,
  label,
  onPick,
  signatures,
}: {
  fields: ExtractedField[];
  label: (path: string) => string;
  onPick: (path: string) => void;
  signatures?: ReactNode;
}) {
  const t = useTranslations("imports.leases");
  const shown = orderedFields(fields).filter((one) => one.field.value || one.field.required);
  const shownValue = (field: ExtractedField) => {
    if (!field.value) return t("reviewPane.summary.empty");
    if (field.path !== "payment_methods") return field.value;
    return payMethods(field.value)
      .map((method) => t(`payMethods.${method}`))
      .join(", ");
  };
  return (
    <div className="grid gap-4 text-sm">
      <p className="text-muted-foreground">{t("reviewPane.summary.description")}</p>
      {REVIEW_GROUPS.map((group) => {
        const rows = shown.filter((one) => one.group === group.key);
        if (rows.length === 0) return null;
        return (
          <section key={group.key} className="grid gap-2 border-t pt-3">
            <h3 className="font-semibold">{t(`groups.${group.key}`)}</h3>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {rows.map(({ field }) => (
                <div key={field.path} className="grid">
                  <dt className="text-muted-foreground text-xs">{label(field.path)}</dt>
                  <dd>
                    <button
                      type="button"
                      className={`text-left underline-offset-2 hover:underline ${needsLookClass(field)}`}
                      onClick={() => onPick(field.path)}
                    >
                      {shownValue(field)}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
      {signatures ?? <Callout tone="info">{t("reviewPane.summary.signaturesAfter")}</Callout>}
    </div>
  );
}

function needsLookClass(field: ExtractedField): string {
  if (field.status === "MISSING" && field.required) return "rounded-sm bg-red-100 px-1 dark:bg-red-950/40";
  return field.status === "UNCERTAIN" && !field.verified ? "rounded-sm bg-amber-100 px-1 dark:bg-amber-950/40" : "";
}

/**
 * The review of one file (FR-PORT-03 section 7): the check strip, the fields by tab, each tab title with what is left to
 * complete, the signature lines, the PDF and the "Récapitulatif"; the page beside the tabs outlines every value read on
 * it. "Enregistrer et passer au suivant" saves what was typed and opens the next file of the batch.
 */
export function LeaseReview({
  file,
  editable,
  nextHref,
  signatures,
}: {
  file: LeaseExtraction;
  editable: boolean;
  nextHref: string;
  /** The signature confirmation of the created lease, shown in "Récapitulatif" (BR-16 to BR-18, BR-23). */
  signatures?: ReactNode;
}) {
  const t = useTranslations("imports.leases");
  const router = useRouter();
  const [tab, setTab] = useState<string>(signatures ? "summary" : REVIEW_GROUPS[0].key);
  const [last, setLast] = useState<string | undefined>(() => checkQueue(file.fields).queue[0]?.field.path);
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<ReturnType<typeof reviewFailureKey>>();
  const drafts = useRef(new Map<string, string>());
  const label = (path: string) => fieldLabel(t as never, path);

  function open(path: string) {
    const found = orderedFields(file.fields).find((one) => one.field.path === path);
    if (!found) return;
    setTab(found.group);
    setLast(path);
    window.setTimeout(() => document.getElementById(`field-${path}`)?.focus(), 0);
  }

  function goToNext() {
    const next = nextToComplete(file.fields, last);
    if (next) open(next.path);
  }

  async function send(change: Parameters<typeof changeExtractedFieldAction>[1]): Promise<boolean> {
    let outcome: Awaited<ReturnType<typeof changeExtractedFieldAction>>;
    try {
      outcome = await changeExtractedFieldAction(file.fileId, change);
    } catch {
      outcome = { status: "refused", reason: undefined, message: undefined };
    }
    if (outcome.status !== "done") {
      setFailure(reviewFailureKey(outcome));
      return false;
    }
    return true;
  }

  function accept() {
    const field = file.fields.find((one) => one.path === last);
    const change = field ? acceptance(field, drafts.current.get(field.path)) : undefined;
    if (!field || !change) {
      if (field) document.getElementById(`field-${field.path}`)?.focus();
      return;
    }
    start(async () => {
      if (!(await send(change))) return;
      drafts.current.delete(field.path);
      setFailure(undefined);
      const next = nextToComplete(file.fields, field.path);
      if (next && next.path !== field.path) open(next.path);
      router.refresh();
    });
  }

  function saveAndNext() {
    start(async () => {
      for (const [path, value] of drafts.current) {
        if (!(await send({ path, value }))) return;
        drafts.current.delete(path);
      }
      router.push(nextHref as `/${string}`);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid content-start gap-3">
        <CheckStrip
          fields={file.fields}
          current={last}
          editable={editable}
          pending={pending}
          onSkip={goToNext}
          onAccept={accept}
          onSummary={() => setTab("summary")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={saveAndNext}>
            {t("reviewPane.saveNext")}
          </Button>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            {t("reviewPane.confidence")}
            <InfoTip help="imports.confidence" term={t("reviewPane.confidence")} />
          </p>
        </div>
        {failure ? <Callout tone="danger">{t(failure)}</Callout> : null}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap justify-start group-data-horizontal/tabs:h-auto">
            {REVIEW_GROUPS.map((group) => {
              const left = toComplete(groupFields(file.fields, reviewPaths(group, file.fields)));
              return (
                <TabsTrigger key={group.key} value={group.key} className={WRAPPED_TAB}>
                  {left > 0
                    ? t("reviewPane.tabCount", { title: t(`groups.${group.key}`), count: left })
                    : t(`groups.${group.key}`)}
                </TabsTrigger>
              );
            })}
            <TabsTrigger value="signatures" className={WRAPPED_TAB}>
              {t("reviewPane.tabs.signatures")}
            </TabsTrigger>
            <TabsTrigger value="summary" className={WRAPPED_TAB}>
              {t("reviewPane.tabs.summary")}
            </TabsTrigger>
            <TabsTrigger value="document" className={WRAPPED_TAB}>
              {t("reviewPane.tabs.document")}
            </TabsTrigger>
          </TabsList>
          {REVIEW_GROUPS.map((group) => (
            <TabsContent key={group.key} value={group.key} className="grid gap-2 sm:grid-cols-2">
              {groupFields(file.fields, reviewPaths(group, file.fields)).map((field) => (
                <FieldEditor
                  key={`${field.path}-${field.value ?? ""}`}
                  fileId={file.fileId}
                  editable={editable}
                  field={field}
                  label={label(field.path)}
                  status={t(fieldStatusKey(field))}
                  page={t("page", { page: field.source?.page ?? 0 })}
                  onFocus={() => setLast(field.path)}
                  onDraft={(value) => {
                    if (value === undefined) drafts.current.delete(field.path);
                    else drafts.current.set(field.path, value);
                  }}
                />
              ))}
            </TabsContent>
          ))}
          <TabsContent value="signatures" className="grid gap-2 text-sm">
            <Callout tone="info">{t("signatures.proof")}</Callout>
            <p className="text-muted-foreground flex items-center gap-1 text-xs">
              {t("reviewPane.verdicts")}
              <InfoTip help="imports.signatureVerdict" term={t("reviewPane.verdicts")} />
            </p>
            {file.signatures.length === 0 ? (
              <p className="text-muted-foreground">{t("signatures.noLinesRead")}</p>
            ) : (
              <ul className="grid gap-2">
                {file.signatures.map((line) => (
                  <li
                    key={line.label}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2"
                  >
                    <span>
                      {t(`signatures.${lineTitleKey(line)}`, { rank: line.rank })}
                      {line.name ? ` · ${line.name}` : ""}
                    </span>
                    <Badge variant={VERDICT_TONE[line.verdict]}>{t(`signatures.verdicts.${line.verdict}`)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="summary">
            <LeaseSummary fields={file.fields} label={label} onPick={open} signatures={signatures} />
          </TabsContent>
          <TabsContent value="document" className="grid gap-2 text-sm">
            <iframe
              src={fileContentHref(file.fileId)}
              title={t("reviewPane.documentTitle", { name: file.fileName })}
              className="h-[70vh] w-full rounded-md border"
            />
            <a href={fileContentHref(file.fileId)} target="_blank" rel="noopener" className="underline">
              {t("reviewPane.openPdf")}
            </a>
          </TabsContent>
        </Tabs>
      </div>
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <SourcePage fileId={file.fileId} fields={file.fields} current={last} label={label} onPick={open} />
      </aside>
    </div>
  );
}
