"use client";

import { useRef, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "@/i18n/navigation";

import {
  boxPercent,
  fieldLabel,
  fieldStatusKey,
  fileContentHref,
  groupFields,
  type LeaseExtraction,
  lineTitleKey,
  nextToComplete,
  REVIEW_GROUPS,
  reviewFailureKey,
  reviewPaths,
  type SourceBox,
  toComplete,
} from "../schemas/lease-batches.schema";
import { changeExtractedFieldAction } from "../server/lease-batches.actions";
import { FieldEditor } from "./lease-batch-actions";

/** The tab row wraps on a narrow screen: each tab keeps its own height instead of the row's (FR-PORT-03 section 7), and an inactive label keeps AA contrast on the muted row. */
const WRAPPED_TAB = "h-8 flex-none text-foreground/80";

const VERDICT_TONE = { MARK: "secondary", EMPTY: "destructive", UNSURE: "outline" } as const;

/** The page a value was read on, with its source box framed (FR-PORT-03 section 7). */
export function SourcePage({ fileId, box }: { fileId: string; box: SourceBox | undefined }) {
  const t = useTranslations("imports.leases.reviewPane");
  const [size, setSize] = useState<{ page: number; width: number; height: number } | null>(null);
  if (!box) return <p className="text-muted-foreground text-sm">{t("sourceHint")}</p>;
  const frame = size !== null && size.page === box.page ? boxPercent(box, size) : undefined;
  return (
    <figure className="grid gap-2">
      <figcaption className="text-muted-foreground text-xs">{t("sourcePage", { page: box.page })}</figcaption>
      <div className="relative overflow-hidden rounded-md border bg-white">
        {/* biome-ignore lint/performance/noImgElement: a page rendered for this request, never optimized nor cached */}
        <img
          key={box.page}
          src={fileContentHref(fileId, box.page)}
          alt={t("sourceAlt", { page: box.page })}
          className="block h-auto w-full"
          onLoad={(event) =>
            setSize({
              page: box.page,
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
        {frame ? (
          <span
            data-testid="source-box"
            className="pointer-events-none absolute rounded-sm border-2 border-amber-500 bg-amber-300/20"
            style={frame}
          />
        ) : null}
      </div>
    </figure>
  );
}

/**
 * The review of one file (FR-PORT-03 section 7): the fields by tab, each tab title with what is left to complete, the
 * signature lines and the PDF; the page beside the tabs frames where the focused value was read. "Champ suivant à
 * compléter" goes to the next value that needs a look; "Enregistrer et passer au suivant" saves what was typed and opens
 * the next file of the batch.
 */
export function LeaseReview({
  file,
  editable,
  nextHref,
}: {
  file: LeaseExtraction;
  editable: boolean;
  nextHref: string;
}) {
  const t = useTranslations("imports.leases");
  const router = useRouter();
  const [tab, setTab] = useState<string>(REVIEW_GROUPS[0].key);
  const [box, setBox] = useState<SourceBox>();
  const [last, setLast] = useState<string>();
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<ReturnType<typeof reviewFailureKey>>();
  const drafts = useRef(new Map<string, string>());
  const next = nextToComplete(file.fields, last);

  function goToNext() {
    if (!next) return;
    setTab(next.group);
    setLast(next.path);
    setBox(file.fields.find((field) => field.path === next.path)?.source ?? undefined);
    window.setTimeout(() => document.getElementById(`field-${next.path}`)?.focus(), 0);
  }

  function saveAndNext() {
    start(async () => {
      for (const [path, value] of drafts.current) {
        let outcome: Awaited<ReturnType<typeof changeExtractedFieldAction>>;
        try {
          outcome = await changeExtractedFieldAction(file.fileId, { path, value });
        } catch {
          outcome = { status: "refused", reason: undefined, message: undefined };
        }
        if (outcome.status !== "done") {
          setFailure(reviewFailureKey(outcome));
          return;
        }
        drafts.current.delete(path);
      }
      router.push(nextHref as `/${string}`);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid content-start gap-3">
        <div className="flex flex-wrap gap-2">
          {editable ? (
            <Button type="button" size="sm" variant="outline" disabled={!next} onClick={goToNext}>
              {t("reviewPane.nextField")}
            </Button>
          ) : null}
          <Button type="button" size="sm" disabled={pending} onClick={saveAndNext}>
            {t("reviewPane.saveNext")}
          </Button>
        </div>
        {editable && !next ? <p className="text-muted-foreground text-sm">{t("reviewPane.noneLeft")}</p> : null}
        <p className="text-muted-foreground flex items-center gap-1 text-xs">
          {t("reviewPane.confidence")}
          <InfoTip help="imports.confidence" term={t("reviewPane.confidence")} />
        </p>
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
                  label={fieldLabel(t as never, field.path)}
                  status={t(fieldStatusKey(field))}
                  page={t("page", { page: field.source?.page ?? 0 })}
                  onFocus={() => {
                    setLast(field.path);
                    setBox(field.source ?? undefined);
                  }}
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
                  <li key={line.label}>
                    <button
                      type="button"
                      className="hover:bg-muted flex w-full flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-left"
                      onClick={() => setBox(line.box ?? undefined)}
                    >
                      <span>
                        {t(`signatures.${lineTitleKey(line)}`, { rank: line.rank })}
                        {line.name ? ` · ${line.name}` : ""}
                      </span>
                      <Badge variant={VERDICT_TONE[line.verdict]}>{t(`signatures.verdicts.${line.verdict}`)}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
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
        <SourcePage fileId={file.fileId} box={box} />
      </aside>
    </div>
  );
}
