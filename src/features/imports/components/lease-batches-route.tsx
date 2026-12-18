import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchPaymentInstructions } from "@/features/payment-methods/server/payment-methods.service";
import { fetchDepositEmails } from "@/features/rent-payments/server/rent-payments.service";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import {
  type BatchCounts,
  byAddress,
  checkKey,
  collectSteps,
  confirmedCount,
  editable,
  fieldLabel,
  type ImportFile,
  MAX_LEASE_FILES,
  nextFileToReview,
  overlapHref,
  period,
  stillReading,
} from "../schemas/lease-batches.schema";
import {
  fetchLeaseBatch,
  fetchLeaseBatches,
  fetchLeaseExtraction,
  fetchSignatureCheck,
} from "../server/lease-batches.service";
import {
  FileActions,
  ImportReadyButton,
  InviteTenantsButton,
  LeaseDropZone,
  OpenBatchButton,
  RefreshWhileReading,
  SameBuildingAnswer,
  UseSuggestion,
} from "./lease-batch-actions";
import { LeaseReview } from "./lease-review";
import { ConfirmSignedButton, SignaturePanel } from "./signature-panel";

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

/** One file of the batch: its unit and tenant once read, its state, and what still blocks it. */
async function FileLine({ file }: { file: ImportFile }) {
  const t = await getTranslations("imports.leases");
  const label = [file.unit ? t("unitLabel", { unit: file.unit }) : undefined, file.tenant].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b pb-2 text-sm">
      <span className="grid">
        {REVIEWABLE.includes(file.state) ? (
          <Link href={`/imports/leases/files/${file.id}` as `/${string}`} className="underline">
            {file.fileName}
          </Link>
        ) : (
          <span>{file.fileName}</span>
        )}
        {label ? <span className="text-muted-foreground text-xs">{label}</span> : null}
      </span>
      <span className="flex items-center gap-2">
        {file.state === "NEEDS_REVIEW" ? (
          <span className="text-muted-foreground">{t("toComplete", { count: file.blocking })}</span>
        ) : null}
        {file.state === "IMPORTED" && !file.confirmedAt ? (
          <span className="text-muted-foreground">{t("toConfirm")}</span>
        ) : null}
        <Badge variant={file.state === "FAILED" ? "destructive" : "outline"}>{t(`states.${file.state}`)}</Badge>
      </span>
    </li>
  );
}

/**
 * FR-PORT-03 BR-30 "Prêt à percevoir les loyers": on the batch itself, every step left between the import and the first
 * rent paid through Escalia, each marked done or to do, with the way to do it.
 */
async function ReadyToCollect({ batchId, counts }: { batchId: string; counts: BatchCounts }) {
  const [t, locale] = await Promise.all([getTranslations("imports.leases.collect"), getLocale()]);
  const [deposits, instructions] = await Promise.all([fetchDepositEmails(locale), fetchPaymentInstructions(locale)]);
  const deposit = deposits?.organization;
  const steps = collectSteps({
    counts,
    depositVerified: Boolean(deposit?.email && deposit.verifiedAt),
    interacInstructions: (instructions ?? []).some(
      (one) => one.method === "INTERAC" && Boolean(one.textFr?.trim() || one.textEn?.trim()),
    ),
  });
  const confirmed = confirmedCount(counts);
  const settings = new Set(["depositEmail", "instructions"]);
  return (
    <Card data-testid="ready-to-collect">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ol className="grid gap-2 text-sm">
          {steps.map((one, index) => (
            <li key={one.step} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <span>
                {index + 1}. {t(`steps.${one.step}`)}
                {settings.has(one.step) && !one.done ? (
                  <>
                    {" · "}
                    <Link href={"/settings/organization#payments" as `/${string}`} className="underline">
                      {t("settings")}
                    </Link>
                  </>
                ) : null}
              </span>
              {one.step === "invite" ? null : (
                <Badge variant={one.done ? "secondary" : "outline"}>{one.done ? t("done") : t("todo")}</Badge>
              )}
            </li>
          ))}
        </ol>
        <InviteTenantsButton batchId={batchId} confirmed={confirmed} />
        {steps.filter((one) => one.step !== "invite").every((one) => one.done) ? (
          <Callout tone="success">{t("ready")}</Callout>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** One batch: the drop zone, then each file with its state chip and what is left to complete. */
export async function LeaseBatchRoute({ id }: { id: string }) {
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("imports.leases"),
    getTranslations("common"),
    getLocale(),
  ]);
  try {
    const batch = await fetchLeaseBatch(id, locale);
    const { counts } = batch;
    return (
      <>
        <PageHeader title={t("title")} description={t("steps")} breadcrumbs={await crumbs(t("batch"))} />
        <RefreshWhileReading reading={stillReading(batch)} />
        {counts.files > 0 ? <ReadyToCollect batchId={batch.id} counts={counts} /> : null}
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
          <CardContent className="grid gap-4">
            {batch.state === "OPEN" ? <ImportReadyButton batchId={batch.id} ready={counts.ready} /> : null}
            <ConfirmSignedButton
              batchId={batch.id}
              count={batch.files.filter((file) => file.confirmable === true).length}
            />
            {batch.files.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("empty")}</p>
            ) : (
              <div className="grid gap-4">
                {byAddress(batch.files).map((group) => (
                  <section key={group.address ?? "-"} className="grid gap-2">
                    <h3 className="text-sm font-semibold">{group.address ?? t("noAddress")}</h3>
                    <ul className="grid gap-2">
                      {group.files.map((file) => (
                        <FileLine key={file.id} file={file} />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </>
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}

/** "Enregistrer et passer au suivant": the next file of the batch to review, or the batch once none is left. */
async function nextHref(file: { fileId: string; batchId: string }, locale: string): Promise<string> {
  try {
    const next = nextFileToReview((await fetchLeaseBatch(file.batchId, locale)).files, file.fileId);
    return next ? `/imports/leases/files/${next}` : `/imports/leases/${file.batchId}`;
  } catch {
    return `/imports/leases/${file.batchId}`;
  }
}

/** What was read from one signed lease, by tab of the review: each value can be corrected or verified (BR-12, BR-14). */
export async function LeaseFileRoute({ id }: { id: string }) {
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("imports.leases"),
    getTranslations("common"),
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
          <Link
            href={`/imports/leases/${file.batchId}` as `/${string}`}
            className="inline-flex min-h-6 items-center underline"
          >
            {t("back")}
          </Link>
        </p>
        {file.state === "FAILED" && file.failure ? (
          <Callout tone="danger">{t(`failures.${file.failure}`)}</Callout>
        ) : null}
        {file.state === "READING" ? <Callout tone="info">{t("states.READING")}</Callout> : null}
        {file.state === "IMPORTED" && file.leaseId ? (
          <Callout tone="success">
            <Link
              href={`/leases/${file.leaseId}` as `/${string}`}
              className="inline-flex min-h-6 items-center underline"
            >
              {t("openLease")}
            </Link>
          </Callout>
        ) : null}
        {file.checks.map((check, index) => (
          <Callout key={`${check.code}-${check.path ?? index}`} tone={check.level === "BLOCK" ? "warning" : "info"}>
            {check.path ? <strong>{fieldLabel(t as never, check.path)} </strong> : null}
            {t(checkKey(check), {
              tenant: check.overlap?.tenant ?? "?",
              period: check.overlap ? period(check.overlap) : "",
              suggestion: check.suggestion ?? "",
            })}
            {check.code === "email_slip" && check.path && check.suggestion && editable(file.state) ? (
              <UseSuggestion fileId={file.fileId} path={check.path} suggestion={check.suggestion} />
            ) : null}
            {check.code === "same_building" && editable(file.state) ? (
              <SameBuildingAnswer
                fileId={file.fileId}
                answer={file.fields.find((field) => field.path === "same_building")?.value}
              />
            ) : null}
            {check.overlap && overlapHref(check.overlap) ? (
              <>
                {" "}
                <Link href={overlapHref(check.overlap) as `/${string}`} className="underline">
                  {t(check.overlap.leaseId ? "seeLease" : "seeFile")}
                </Link>
              </>
            ) : null}
          </Callout>
        ))}
        {editable(file.state) ? <FileActions fileId={file.fileId} state={file.state} /> : null}
        <LeaseReview
          file={file}
          editable={editable(file.state)}
          nextHref={await nextHref(file, locale)}
          signatures={
            file.state === "IMPORTED" && file.leaseId ? <ImportedLeaseSignatures leaseId={file.leaseId} /> : undefined
          }
        />
      </>
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}

/** The signature panel of an imported lease, on its file and on the lease page while it is RECORDED (BR-16). */
export async function ImportedLeaseSignatures({ leaseId }: { leaseId: string }) {
  const [t, locale] = await Promise.all([getTranslations("imports.leases.signatures"), getLocale()]);
  try {
    return <SignaturePanel check={await fetchSignatureCheck(leaseId, locale)} />;
  } catch {
    return <Callout tone="warning">{t("unavailable")}</Callout>;
  }
}
