"use client";

import { useState, useTransition } from "react";

import { FileText } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { Link } from "@/i18n/navigation";

import { CATEGORIES, type DocumentHubPage, type DocumentSubjectType } from "../schemas/documents.schema";

type Query = {
  q: string;
  category?: (typeof CATEGORIES)[number];
  subjectType?: DocumentSubjectType;
  createdFrom?: string;
  createdTo?: string;
  page: number;
};

const SUBJECTS = [
  "ORGANIZATION",
  "BUILDING",
  "UNIT",
  "LEASE",
  "PERSON",
  "REPAIR_REQUEST",
  "ARREARS_CASE",
  "APPLICATION",
  "EQUIPMENT",
  "IMPORT_BATCH",
] as const;
const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / (1024 * 1024)));

function DownloadButton({ id }: { id: string }) {
  const t = useTranslations("documents");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div className="grid justify-items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(false);
          start(async () => {
            const result = await downloadAction(id);
            if (result.status === "link") window.location.assign(result.url);
            else setError(true);
          });
        }}
      >
        {pending ? t("hub.opening") : t("download")}
      </Button>
      {error ? (
        <span role="alert" className="text-destructive text-xs">
          {t("refused")}
        </span>
      ) : null}
    </div>
  );
}

function queryUrl(query: Query, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.subjectType) params.set("subjectType", query.subjectType);
  if (query.createdFrom) params.set("createdFrom", query.createdFrom);
  if (query.createdTo) params.set("createdTo", query.createdTo);
  params.set("page", String(page));
  return `/documents?${params.toString()}` as const;
}

export function DocumentsHub({ page, query }: { page: DocumentHubPage; query: Query }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const pageCount = Math.max(1, Math.ceil(page.total / page.pageSize));
  return (
    <div className="grid gap-5">
      <section
        aria-label={t("hub.filters")}
        className="bg-card grid gap-3 rounded-lg border p-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,14rem)_minmax(10rem,14rem)_auto] sm:items-end"
      >
        <form action="" method="get" className="contents">
          <label htmlFor="document-search" className="grid gap-1.5 text-sm font-medium">
            {t("hub.searchLabel")}
            <Input
              id="document-search"
              name="q"
              type="search"
              maxLength={80}
              defaultValue={query.q}
              placeholder={t("hub.searchPlaceholder")}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            {t("hub.categoryLabel")}
            <select
              name="category"
              defaultValue={query.category ?? ""}
              className="border-input bg-background focus-visible:ring-ring/50 h-(--control-height) rounded-md border px-3 text-sm focus-visible:ring-3"
            >
              <option value="">{t("hub.allCategories")}</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t(`categories.${category}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            {t("hub.subjectLabel")}
            <select
              name="subjectType"
              defaultValue={query.subjectType ?? ""}
              className="border-input bg-background focus-visible:ring-ring/50 h-(--control-height) rounded-md border px-3 text-sm focus-visible:ring-3"
            >
              <option value="">{t("hub.allSubjects")}</option>
              {SUBJECTS.map((subject) => (
                <option key={subject} value={subject}>
                  {t(`subjects.${subject}`)}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="documents-created-from" className="grid gap-1.5 text-sm font-medium">
            {t("hub.createdFrom")}
            <Input id="documents-created-from" name="createdFrom" type="date" defaultValue={query.createdFrom} />
          </label>
          <label htmlFor="documents-created-to" className="grid gap-1.5 text-sm font-medium">
            {t("hub.createdTo")}
            <Input id="documents-created-to" name="createdTo" type="date" defaultValue={query.createdTo} />
          </label>
          <Button type="submit">{t("hub.apply")}</Button>
        </form>
      </section>

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-sm">
        <p>
          {t("hub.usageSummary", { used: megabytes(page.usage.usedBytes), quota: megabytes(page.usage.quotaBytes) })}
        </p>
        <p>{t("hub.resultCount", { count: page.total })}</p>
      </div>
      {page.usage.warning ? <Callout tone="warning">{t("quotaWarning")}</Callout> : null}

      {page.items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t(query.q || query.category || query.subjectType ? "hub.noMatches" : "hub.emptyTitle")}
          description={t(query.q || query.category || query.subjectType ? "hub.noMatchesHint" : "hub.emptyDescription")}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.title")}</TableHead>
                <TableHead>{t("hub.columns.subject")}</TableHead>
                <TableHead>{t("columns.category")}</TableHead>
                <TableHead>{t("hub.columns.version")}</TableHead>
                <TableHead>{t("columns.added")}</TableHead>
                <TableHead>{t("hub.columns.size")}</TableHead>
                <TableHead>
                  <span className="sr-only">{t("hub.columns.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((document) => (
                <TableRow key={document.id}>
                  <TableCell className="max-w-64 font-medium">
                    <span className="line-clamp-2">{document.title}</span>
                    {document.onLegalHold ? (
                      <Badge variant="secondary" className="mt-1">
                        {t("holdBadge")}
                      </Badge>
                    ) : null}
                    {document.contentDestroyed ? (
                      <Badge variant="outline" className="mt-1">
                        {t("removed")}
                      </Badge>
                    ) : null}
                    {document.visibility === "LEASE_PARTIES" ? (
                      <Badge variant="secondary" className="mt-1">
                        {t("hub.shared")}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <span className="block">{t(`subjects.${document.subjectType}`)}</span>
                    <span className="text-muted-foreground font-mono text-xs">{document.subjectId.slice(0, 8)}</span>
                  </TableCell>
                  <TableCell>{t(`categories.${document.category}`)}</TableCell>
                  <TableCell className="tabular-nums">v{document.currentVersion}</TableCell>
                  <TableCell>{format.dateTime(new Date(document.createdAt), { dateStyle: "medium" })}</TableCell>
                  <TableCell className="tabular-nums">
                    {format.number(document.sizeBytes, { maximumFractionDigits: 0 })} {t("hub.bytes")}
                  </TableCell>
                  <TableCell className="text-right">
                    {document.contentDestroyed ? null : <DownloadButton id={document.id} />}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pageCount > 1 ? (
        <nav aria-label={t("hub.pagination")} className="flex items-center justify-center gap-3">
          {page.page > 1 ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={queryUrl(query, page.page - 1)}>{t("hub.previous")}</Link>
            </Button>
          ) : null}
          <span aria-live="polite" className="text-muted-foreground text-sm">
            {t("hub.pageCount", { page: page.page, pages: pageCount })}
          </span>
          {page.page < pageCount ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={queryUrl(query, page.page + 1)}>{t("hub.next")}</Link>
            </Button>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
