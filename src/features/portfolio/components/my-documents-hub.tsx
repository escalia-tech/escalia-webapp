"use client";

import { useState, useTransition } from "react";

import { FileText } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { EmptyState } from "@/components/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { tenantDocumentDownloadAction } from "@/features/portfolio/server/documents.actions";
import { Link } from "@/i18n/navigation";

import { CATEGORIES, type MyDocumentsPage } from "../schemas/documents.schema";

type Query = {
  q: string;
  category?: (typeof CATEGORIES)[number];
  createdFrom?: string;
  createdTo?: string;
  page: number;
};
const GROUPS = ["LEASE", "NOTICE", "RECEIPT", "AGREEMENT", "OTHER"] as const;

function url(query: Query, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.createdFrom) params.set("createdFrom", query.createdFrom);
  if (query.createdTo) params.set("createdTo", query.createdTo);
  params.set("page", String(page));
  return `/documents?${params.toString()}` as const;
}

function TenantDownload({ leaseId, documentId }: { leaseId: string; documentId: string }) {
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
            const result = await tenantDocumentDownloadAction(leaseId, documentId);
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

export function MyDocumentsHub({ page, query }: { page: MyDocumentsPage; query: Query }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const filtered =
    query.q.length > 0 ||
    query.category !== undefined ||
    query.createdFrom !== undefined ||
    query.createdTo !== undefined;
  return (
    <div className="grid gap-5">
      <section
        aria-label={t("hub.filters")}
        className="bg-card grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
      >
        <form action="" method="get" className="contents">
          <label htmlFor="my-documents-search" className="grid gap-1.5 text-sm font-medium">
            {t("hub.searchLabel")}
            <Input
              id="my-documents-search"
              name="q"
              type="search"
              maxLength={80}
              defaultValue={query.q}
              placeholder={t("hub.searchPlaceholder")}
            />
          </label>
          <label htmlFor="my-documents-category" className="grid gap-1.5 text-sm font-medium">
            {t("hub.categoryLabel")}
            <select
              id="my-documents-category"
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
          <label htmlFor="my-documents-from" className="grid gap-1.5 text-sm font-medium">
            {t("hub.createdFrom")}
            <Input id="my-documents-from" name="createdFrom" type="date" defaultValue={query.createdFrom} />
          </label>
          <label htmlFor="my-documents-to" className="grid gap-1.5 text-sm font-medium">
            {t("hub.createdTo")}
            <Input id="my-documents-to" name="createdTo" type="date" defaultValue={query.createdTo} />
          </label>
          <Button type="submit">{t("hub.apply")}</Button>
        </form>
      </section>

      {page.items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t(filtered ? "hub.noMatches" : "tenantHub.emptyTitle")}
          description={t(filtered ? "hub.noMatchesHint" : "tenantHub.emptyDescription")}
        />
      ) : (
        <div className="grid gap-4">
          {GROUPS.map((group) => {
            const items = page.items.filter(({ document }) => {
              const category = document.category;
              if (group === "OTHER") return !["LEASE", "NOTICE", "RECEIPT", "AGREEMENT"].includes(category);
              return category === group;
            });
            if (items.length === 0) return null;
            return (
              <section key={group} aria-labelledby={`tenant-docs-${group}`} className="grid gap-2">
                <h2 id={`tenant-docs-${group}`} className="text-base font-semibold">
                  {t(`tenantHub.groups.${group}`)}
                </h2>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("columns.title")}</TableHead>
                        <TableHead>{t("columns.category")}</TableHead>
                        <TableHead>{t("columns.added")}</TableHead>
                        <TableHead>{t("hub.columns.size")}</TableHead>
                        <TableHead>
                          <span className="sr-only">{t("hub.columns.actions")}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map(({ leaseId, document }) => (
                        <TableRow key={`${leaseId}-${document.id}`}>
                          <TableCell className="max-w-64 font-medium">
                            <span className="line-clamp-2">{document.title}</span>
                            {document.contentDestroyed ? (
                              <Badge variant="outline" className="mt-1">
                                {t("removed")}
                              </Badge>
                            ) : null}
                          </TableCell>
                          <TableCell>{t(`categories.${document.category}`)}</TableCell>
                          <TableCell>
                            {format.dateTime(new Date(document.createdAt), { dateStyle: "medium" })}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {format.number(document.sizeBytes, { maximumFractionDigits: 0 })} {t("hub.bytes")}
                          </TableCell>
                          <TableCell className="text-right">
                            {document.contentDestroyed ? null : (
                              <TenantDownload leaseId={leaseId} documentId={document.id} />
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {pages > 1 ? (
        <nav aria-label={t("hub.pagination")} className="flex items-center justify-center gap-3">
          {page.page > 1 ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={url(query, page.page - 1)}>{t("hub.previous")}</Link>
            </Button>
          ) : null}
          <span aria-live="polite" className="text-muted-foreground text-sm">
            {t("hub.pageCount", { page: page.page, pages })}
          </span>
          {page.page < pages ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={url(query, page.page + 1)}>{t("hub.next")}</Link>
            </Button>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
