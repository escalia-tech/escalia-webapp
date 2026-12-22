import type { ReactNode } from "react";

import { notFound } from "next/navigation";

import { WrenchIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LiveRefresh } from "@/features/leases/components/live-refresh";
import { MessagesPanel } from "@/features/leases/components/messages-panel";
import { fetchThreadConversation } from "@/features/leases/server/messages.service";
import { EmergencyContacts } from "@/features/rights/components/emergency-contacts";
import { fetchRightsGuide } from "@/features/rights/server/rights.service";
import { TenantEntryNotices } from "@/features/showings/components/tenant-entry-notices";
import { TIME_ZONE } from "@/features/showings/schemas/showings.schema";
import { fetchEntryNotices } from "@/features/showings/server/showings.service";
import { Link } from "@/i18n/navigation";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import {
  type RepairDetail,
  type RepairSummary,
  type RepairView,
  repairPath,
  supportedActions,
} from "../schemas/repairs.schema";
import { createRepairAction, findRepairSuggestionAction, updateRepairAction } from "../server/repairs.actions";
import { fetchRepair, fetchRepairLocations, fetchRepairs } from "../server/repairs.service";
import { RepairIntakeForm, RepairTransitions } from "./repair-forms";
import { RepairPlaybackRefresh } from "./repair-playback-refresh";

async function routeLabels(view: RepairView) {
  const [t, parentLabel] = await Promise.all([
    getTranslations("repairs"),
    view === "tenant"
      ? getTranslations("leases").then((translate) => translate("tenant.title"))
      : getTranslations("portfolio").then((translate) => translate("list.title")),
  ]);
  return {
    t,
    title: t(view === "tenant" ? "tenantTitle" : "landlordTitle"),
    parent: {
      label: parentLabel,
      href: view === "tenant" ? ("/tenant?all=1" as const) : ("/buildings" as const),
    },
  };
}

async function loadPage<T>(request: Promise<T>) {
  try {
    return { ok: true, value: await request } as const;
  } catch (error) {
    return { ok: false, error } as const;
  }
}

async function ReadFailure({
  error,
  locale,
  href,
  detail = false,
}: {
  error: unknown;
  locale: string;
  href: `/${string}`;
  detail?: boolean;
}) {
  redirectIfUnauthenticated(error, locale, href);
  const state = failureState(error);
  if (detail && state === "notFound") notFound();
  if (state === "unavailable" || state === "notConnected") {
    getLogger("repairs").warn("repairs.read.failed", { operation: detail ? "detail" : "list", state });
  }
  const [t, common] = await Promise.all([getTranslations("repairs"), getTranslations("common")]);
  return (
    <Callout tone="warning">
      {common(`states.${state}`)}
      {state === "unavailable" ? (
        <Link href={href} className="ms-2 underline">
          {t("retry")}
        </Link>
      ) : null}
    </Callout>
  );
}

async function TenantRepairIntake({ locale }: { locale: string }) {
  const t = await getTranslations("repairs");
  const [locations, guide] = await Promise.all([
    settle(fetchRepairLocations(locale)),
    settle(fetchRightsGuide("TENANT", locale)),
  ]);
  if (!locations.ok) return <Callout tone="warning">{t("intake.locationsUnavailable")}</Callout>;
  if (locations.value.items.length === 0) return <Callout>{t("intake.noLocations")}</Callout>;
  if (new Set(locations.value.items.map(({ kind, id }) => `${kind}:${id}`)).size !== locations.value.items.length) {
    return <Callout tone="warning">{t("intake.locationsUnavailable")}</Callout>;
  }
  const emergencyBlock = guide.ok ? (
    <div className="grid gap-3">
      <EmergencyContacts contacts={guide.value.contacts} />
      <nav aria-label={t("intake.rightsLinks")} className="flex flex-wrap gap-2">
        <Link
          href={`/droits/tenant-repairs#${locale.startsWith("en") ? "an-urgent-repair" : "une-reparation-urgente"}`}
          className="bg-secondary text-secondary-foreground inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium underline-offset-4 hover:underline"
        >
          {t("intake.urgentRepairRights")}
        </Link>
        <Link
          href={`/droits/tenant-repairs#${locale.startsWith("en") ? "a-dwelling-unfit-for-habitation" : "un-logement-impropre-a-lhabitation"}`}
          className="bg-secondary text-secondary-foreground inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium underline-offset-4 hover:underline"
        >
          {t("intake.unfitDwellingRights")}
        </Link>
      </nav>
    </div>
  ) : null;
  return (
    <RepairIntakeForm
      locations={locations.value.items}
      submit={createRepairAction}
      suggestAction={findRepairSuggestionAction}
      emergencyBlock={emergencyBlock}
    />
  );
}

function RepairSummaryBadges({
  summary,
  t,
}: {
  summary: RepairSummary;
  t: Awaited<ReturnType<typeof routeLabels>>["t"];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant={summary.urgency === "URGENT" ? "destructive" : "outline"}>
        {t(`urgency.${summary.urgency}`)}
      </Badge>
      <Badge variant="secondary">{t(`state.${summary.state}`)}</Badge>
    </div>
  );
}

function repairDate(locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE });
}

export async function RepairListRoute({ view, page }: { view: RepairView; page: number }) {
  const [locale, { t, title, parent }] = await Promise.all([getLocale(), routeLabels(view)]);
  const base = repairPath(view);
  const pageHref = (number: number) => (number === 1 ? base : (`${base}?page=${number}` as const));
  const result = await loadPage(fetchRepairs(view, page, locale));
  const intake = view === "tenant" ? await TenantRepairIntake({ locale }) : null;
  const date = repairDate(locale);
  return (
    <>
      <LiveRefresh type="repair" />
      <PageHeader
        title={title}
        description={t(view === "tenant" ? "tenantDescription" : "landlordDescription")}
        breadcrumbs={[parent, { label: title }]}
      />
      {result.ok ? (
        <div className="grid gap-5">
          <section className="grid gap-3" aria-labelledby="repair-list-title">
            <h2 id="repair-list-title">{t("listTitle")}</h2>
            {result.value.items.length ? (
              <ul className="grid gap-2">
                {result.value.items.map((summary) => (
                  <li key={summary.id}>
                    <Link
                      href={`${base}/${summary.id}`}
                      className="bg-card hover:bg-muted grid gap-2 rounded-lg border p-4 sm:grid-cols-[1fr_auto]"
                    >
                      <span className="min-w-0 wrap-break-word">
                        <span className="block font-semibold">
                          {summary.reference} · {t(`category.${summary.category}`)}
                        </span>
                        <span className="text-muted-foreground block text-sm">
                          {summary.locationLabel} ·{" "}
                          <time dateTime={summary.createdAt}>{date.format(new Date(summary.createdAt))}</time>
                        </span>
                      </span>
                      <RepairSummaryBadges summary={summary} t={t} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={WrenchIcon} title={t("empty")} description={t("emptyHint")} />
            )}
            {result.value.page.page > 1 || result.value.page.totalCount > result.value.page.pageSize ? (
              <nav aria-label={t("pagination.title")} className="flex flex-wrap items-center gap-3">
                {result.value.page.page > 1 ? (
                  <Button variant="outline" asChild>
                    <Link href={pageHref(result.value.page.page - 1)}>{t("pagination.previous")}</Link>
                  </Button>
                ) : null}
                <span className="text-sm">{t("pagination.page", { page: result.value.page.page })}</span>
                {result.value.page.page * result.value.page.pageSize < result.value.page.totalCount ? (
                  <Button variant="outline" asChild>
                    <Link href={pageHref(result.value.page.page + 1)}>{t("pagination.next")}</Link>
                  </Button>
                ) : null}
              </nav>
            ) : null}
          </section>
          {intake}
        </div>
      ) : (
        <ReadFailure error={result.error} locale={locale} href={pageHref(page)} />
      )}
    </>
  );
}

function RepairMediaList({
  media,
  t,
}: {
  media: RepairDetail["media"];
  t: Awaited<ReturnType<typeof routeLabels>>["t"];
}) {
  let photo = 0;
  return (
    <section className="bg-card grid gap-3 rounded-lg border p-5" aria-labelledby="repair-media-title">
      <h2 id="repair-media-title">{t("media.shown")}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {media.map((item) => {
          const label = item.kind === "VIDEO" ? t("media.video") : t("media.photo", { number: ++photo });
          const videoUrl = item.playbackState === "READY" && item.playbackUrl ? item.playbackUrl : item.downloadUrl;
          let downloadLink: ReactNode;
          if (!item.downloadUrl) {
            downloadLink = <span className="text-muted-foreground">{t("media.unavailable")}</span>;
          } else if (item.kind === "VIDEO") {
            downloadLink = (
              <a href={item.downloadUrl} download className="underline underline-offset-4">
                {t("media.downloadVideo")}
              </a>
            );
          } else {
            downloadLink = (
              <a href={item.downloadUrl} target="_blank" rel="noopener noreferrer" className="underline">
                {t("media.open")} — {label}
              </a>
            );
          }
          return (
            <li key={item.documentId} className="grid gap-1 text-sm">
              {videoUrl && item.kind === "VIDEO" ? (
                // biome-ignore lint/a11y/useMediaCaption: a tenant's phone video of a repair has no captions to offer.
                <video controls preload="metadata" src={videoUrl} className="w-full rounded-md border" />
              ) : null}
              {item.kind === "VIDEO" && item.playbackState === "PENDING" ? (
                <p className="text-muted-foreground text-sm">{t("media.playbackPending")}</p>
              ) : null}
              {item.kind === "VIDEO" && item.playbackState === "FAILED" ? (
                <p className="text-muted-foreground text-sm">{t("media.playbackFailed")}</p>
              ) : null}
              {item.downloadUrl && item.kind === "PHOTO" ? (
                // biome-ignore lint/performance/noImgElement: a short-lived signed link, not an optimisable asset.
                <img
                  src={item.downloadUrl}
                  alt={label}
                  className="aspect-square w-full rounded-md border object-cover"
                />
              ) : null}
              {downloadLink}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export async function RepairDetailRoute({ view, id }: { view: RepairView; id: string }) {
  const [locale, { t, title, parent }] = await Promise.all([getLocale(), routeLabels(view)]);
  const base = repairPath(view);
  const crumbs = [parent, { label: title, href: base }];
  const result = await loadPage(fetchRepair(view, id, locale));
  if (!result.ok)
    return (
      <>
        <PageHeader title={title} breadcrumbs={crumbs} />
        <ReadFailure error={result.error} locale={locale} href={`${base}/${id}`} detail />
      </>
    );
  const {
    summary,
    description,
    entryPermission,
    availability,
    timeline,
    allowedActions,
    media,
    petNotes,
    accessNotes,
  } = result.value;
  const conversation = result.value.threadId
    ? await fetchThreadConversation(result.value.threadId, locale, view === "tenant")
    : null;
  const notices = view === "tenant" ? await settle(fetchEntryNotices(locale)) : null;
  const linkedNotices =
    notices?.ok === true ? notices.value.filter((notice) => notice.repairRequestId === summary.id) : [];
  const entryNoticeUnavailable =
    view === "tenant" &&
    notices !== null &&
    !notices.ok &&
    summary.unitId !== null &&
    summary.unitId !== undefined &&
    (summary.state === "SCHEDULED" || summary.state === "IN_PROGRESS");
  const date = repairDate(locale);
  const actions = supportedActions(allowedActions, view).map((action) => ({
    action,
    submit: updateRepairAction.bind(null, view, summary.id, action),
  }));
  return (
    <>
      <LiveRefresh type="repair" id={summary.id} />
      <PageHeader
        title={summary.reference}
        description={summary.locationLabel}
        breadcrumbs={[...crumbs, { label: summary.reference }]}
      />
      <div className="grid gap-5">
        <section className="bg-card grid gap-3 rounded-lg border p-5" aria-labelledby="repair-description-title">
          <h2 id="repair-description-title">{t(`category.${summary.category}`)}</h2>
          <RepairSummaryBadges summary={summary} t={t} />
          <p className="wrap-break-word whitespace-pre-wrap">{description}</p>
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="font-medium">{t("submitted")}</dt>
              <dd>
                <time dateTime={summary.createdAt}>{date.format(new Date(summary.createdAt))}</time>
              </dd>
            </div>
            {summary.room ? (
              <div>
                <dt className="font-medium">{t("fields.room")}</dt>
                <dd className="wrap-break-word">{summary.room}</dd>
              </div>
            ) : null}
            {summary.unitId ? (
              <>
                <div>
                  <dt className="font-medium">{t("fields.entryPermission")}</dt>
                  <dd>{t(entryPermission ? "yes" : "no")}</dd>
                </div>
                {availability ? (
                  <div>
                    <dt className="font-medium">{t("fields.availability")}</dt>
                    <dd className="wrap-break-word whitespace-pre-wrap">{availability}</dd>
                  </div>
                ) : null}
              </>
            ) : null}
          </dl>
        </section>
        {media.length ? (
          <>
            <RepairPlaybackRefresh pending={media.some((item) => item.playbackState === "PENDING")} />
            <RepairMediaList media={media} t={t} />
          </>
        ) : null}
        {view === "landlord" && (petNotes || accessNotes) ? (
          <section className="bg-card grid gap-3 rounded-lg border p-5" aria-labelledby="repair-notes-title">
            <h2 id="repair-notes-title">{t("notes.shownTitle")}</h2>
            <p className="text-muted-foreground text-sm">{t("notes.auditHint")}</p>
            <dl className="grid gap-2 text-sm">
              {petNotes ? (
                <div>
                  <dt className="font-medium">{t("fields.petNotes")}</dt>
                  <dd className="wrap-break-word whitespace-pre-wrap">{petNotes}</dd>
                </div>
              ) : null}
              {accessNotes ? (
                <div>
                  <dt className="font-medium">{t("fields.accessNotes")}</dt>
                  <dd className="wrap-break-word whitespace-pre-wrap">{accessNotes}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        ) : null}
        {linkedNotices.length ? <TenantEntryNotices notices={linkedNotices} /> : null}
        {result.value.threadId ? (
          <MessagesPanel leaseId={result.value.threadId} thread={conversation} tenant={view === "tenant"} threadId />
        ) : null}
        {entryNoticeUnavailable ? (
          <Callout tone="warning">
            {t("entryNoticeUnavailable")}{" "}
            <Link href={`${base}/${summary.id}`} className="underline">
              {t("retry")}
            </Link>
          </Callout>
        ) : null}
        {actions.length ? (
          <RepairTransitions
            actions={actions}
            currentUrgency={summary.urgency}
            requiresEntryNotice={summary.unitId !== null && summary.unitId !== undefined}
            entryPermission={entryPermission}
            availability={availability}
          />
        ) : null}
        <section className="bg-card grid gap-3 rounded-lg border p-5" aria-labelledby="repair-timeline-title">
          <h2 id="repair-timeline-title">{t("timeline.title")}</h2>
          {timeline.length ? (
            <ol className="grid gap-3">
              {timeline.map(({ visit, ...event }) => (
                <li key={event.id} className="grid gap-1 border-s-2 ps-3">
                  <p className="font-medium">
                    {event.type === "STATE_CHANGED" && event.toState
                      ? t(`state.${event.toState}`)
                      : t(`timeline.${event.type}`)}
                  </p>
                  {event.type === "URGENCY_CHANGED" && event.fromUrgency && event.toUrgency ? (
                    <p className="text-sm">
                      {t("timeline.urgencyChange", {
                        from: t(`urgency.${event.fromUrgency}`),
                        to: t(`urgency.${event.toUrgency}`),
                      })}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground text-sm">
                    {t(`actor.${event.actorType}`)} ·{" "}
                    <time dateTime={event.createdAt}>{date.format(new Date(event.createdAt))}</time>
                  </p>
                  {visit ? (
                    <div className="grid gap-1 text-sm">
                      <p>
                        {t.rich("timeline.visitWindow", {
                          startDate: date.format(new Date(visit.window.start)),
                          endDate: date.format(new Date(visit.window.end)),
                          start: (chunks) => <time dateTime={visit.window.start}>{chunks}</time>,
                          end: (chunks) => <time dateTime={visit.window.end}>{chunks}</time>,
                        })}
                      </p>
                      <p className="wrap-break-word">{t("timeline.visitor", { who: visit.who })}</p>
                    </div>
                  ) : null}
                  {event.note ? <p className="wrap-break-word whitespace-pre-wrap">{event.note}</p> : null}
                  {event.expectedDate ? (
                    <p className="text-sm">
                      {t("timeline.expectedDate", {
                        date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
                          new Date(event.expectedDate),
                        ),
                      })}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-muted-foreground text-sm">{t("timeline.empty")}</p>
          )}
        </section>
      </div>
    </>
  );
}
