import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import {
  type ExtractedField,
  fieldStatusKey,
  groupFields,
  type ImportFile,
  MAX_LEASE_FILES,
  REVIEW_GROUPS,
  stillReading,
  toComplete,
} from "../schemas/lease-batches.schema";
import { fetchLeaseBatch, fetchLeaseBatches, fetchLeaseExtraction } from "../server/lease-batches.service";
import { LeaseDropZone, OpenBatchButton, RefreshWhileReading } from "./lease-batch-actions";

async function crumbs(title?: string) {
  const [tNav, t] = await Promise.all([getTranslations("shell.nav.items"), getTranslations("imports")]);
  const base = [
    { label: tNav("dashboard"), href: "/dashboard" as const },
    { label: t("leases.title"), href: "/imports" as const },
  ];
  return title ? [...base, { label: title }] : base;
}

const REVIEWABLE: ImportFile["state"][] = ["NEEDS_REVIEW", "READY", "FAILED", "IMPORTED"];

/** The card of the imports page: start a batch of signed leases, or go back to one (FR-PORT-03 section 7). */
export async function LeaseBatchesCard() {
  const [t, locale] = await Promise.all([getTranslations("imports.leases"), getLocale()]);
  let items: Awaited<ReturnType<typeof fetchLeaseBatches>>["items"] = [];
  try {
    items = (await fetchLeaseBatches(locale)).items;
  } catch {
    items = [];
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <OpenBatchButton />
        {items.length > 0 ? (
          <ul className="grid gap-2">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/imports/leases/${item.id}` as `/${string}`}
                  className="hover:bg-muted flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                >
                  <span>{t("batchLine", { files: item.counts.files, ready: item.counts.ready })}</span>
                  <Badge variant="outline">{t(`batchStates.${item.state}`)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** One batch: the drop zone, then each file with its state chip and what is left to complete. */
export async function LeaseBatchRoute({ id }: { id: string }) {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("imports.leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  try {
    const batch = await fetchLeaseBatch(id, locale);
    const { counts } = batch;
    return (
      <>
        <PageHeader title={t("title")} description={t("steps")} breadcrumbs={await crumbs(t("batch"))} />
        <RefreshWhileReading reading={stillReading(batch)} />
        {batch.state === "OPEN" ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("deposit")}</CardTitle>
            </CardHeader>
            <CardContent>
              <LeaseDropZone batchId={batch.id} room={Math.max(0, MAX_LEASE_FILES - counts.files)} />
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardHeader>
            <CardTitle>{t("review")}</CardTitle>
            <CardDescription>
              {t("summary", {
                files: counts.files,
                reading: counts.reading,
                ready: counts.ready,
                review: counts.needsReview,
                failed: counts.failed,
              })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {batch.files.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("empty")}</p>
            ) : (
              <ul className="grid gap-2">
                {batch.files.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-2 text-sm">
                    {REVIEWABLE.includes(file.state) ? (
                      <Link href={`/imports/leases/files/${file.id}` as `/${string}`} className="underline">
                        {file.fileName}
                      </Link>
                    ) : (
                      <span>{file.fileName}</span>
                    )}
                    <span className="flex items-center gap-2">
                      {file.state === "NEEDS_REVIEW" ? (
                        <span className="text-muted-foreground">
                          {t("toComplete", { count: file.missing + file.uncertain })}
                        </span>
                      ) : null}
                      <Badge variant={file.state === "FAILED" ? "destructive" : "outline"}>
                        {t(`states.${file.state}`)}
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </>
    );
  } catch (error) {
    return <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>;
  }
}

function FieldRow({
  field,
  label,
  status,
  page,
}: {
  field: ExtractedField;
  label: string;
  status: string;
  page: string;
}) {
  const tone = field.status === "MISSING" && field.required ? "destructive" : "outline";
  return (
    <div
      className={`grid gap-1 rounded-md border p-2 text-sm ${field.status === "UNCERTAIN" ? "border-amber-500" : ""} ${field.status === "MISSING" && field.required ? "border-red-500" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <Badge variant={tone}>{status}</Badge>
      </div>
      <span>{field.value ?? "-"}</span>
      {field.source ? <span className="text-muted-foreground text-xs">{page}</span> : null}
    </div>
  );
}

/** What was read from one signed lease, by tab of the review (read-only in this slice; edits come next). */
export async function LeaseFileRoute({ id }: { id: string }) {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("imports.leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  try {
    const file = await fetchLeaseExtraction(id, locale);
    return (
      <>
        <PageHeader
          title={file.fileName}
          description={t(`states.${file.state}`)}
          breadcrumbs={await crumbs(t("batch"))}
        />
        <p className="text-sm">
          <Link href={`/imports/leases/${file.batchId}` as `/${string}`} className="underline">
            {t("back")}
          </Link>
        </p>
        {file.state === "FAILED" && file.failure ? (
          <Callout tone="danger">{t(`failures.${file.failure}`)}</Callout>
        ) : null}
        {file.state !== "FAILED" && file.state !== "READING" && !file.formRecognized ? (
          <Callout tone="warning">{t("notForm")}</Callout>
        ) : null}
        {file.state === "READING" ? <Callout tone="info">{t("states.READING")}</Callout> : null}
        {file.state === "NEEDS_REVIEW" ? (
          <Callout tone="warning">{t("toComplete", { count: toComplete(file.fields) })}</Callout>
        ) : null}
        {REVIEW_GROUPS.map((group) => (
          <Card key={group.key}>
            <CardHeader>
              <CardTitle>{t(`groups.${group.key}`)}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {groupFields(file.fields, group.paths).map((field) => (
                <FieldRow
                  key={field.path}
                  field={field}
                  label={t(`fields.${field.path}`)}
                  status={t(fieldStatusKey(field))}
                  page={t("page", { page: field.source?.page ?? 0 })}
                />
              ))}
            </CardContent>
          </Card>
        ))}
      </>
    );
  } catch (error) {
    return <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>;
  }
}
