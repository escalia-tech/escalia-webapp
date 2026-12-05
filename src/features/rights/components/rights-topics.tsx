"use client";

import { useDeferredValue, useId, useState } from "react";

import { ChevronRightIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";

import { type RightsEntry, searchArticles } from "../schemas/rights.schema";

/** The topics of the guide with "En bref", and a search over titles and summaries (section 3, "search"). */
export function RightsTopics({ articles }: { articles: RightsEntry[] }) {
  const t = useTranslations("rights.topics");
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const shown = searchArticles(articles, deferred);
  const searchId = useId();
  return (
    <section aria-labelledby="topics-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="topics-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <div className="relative w-full sm:w-72">
          <label htmlFor={searchId} className="sr-only">
            {t("search")}
          </label>
          <SearchIcon aria-hidden className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="pl-8"
          />
        </div>
      </div>
      <p role="status" className="sr-only">
        {t("count", { count: shown.length })}
      </p>
      {shown.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((article) => (
            <li key={article.id}>
              <Link
                href={`/droits/${article.id}` as `/${string}`}
                className="hover:bg-muted/50 focus-visible:ring-ring group flex h-full flex-col gap-2 rounded-xl border p-4 focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="flex items-center justify-between gap-2 font-semibold">
                  {article.title}
                  <ChevronRightIcon aria-hidden className="text-muted-foreground size-4 shrink-0" />
                </span>
                <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
                  {article.summary.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                {article.updatedOn ? <span className="text-xs font-medium">{t("updated")}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
