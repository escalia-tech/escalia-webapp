import { ExternalLinkIcon, ScaleIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { actionHref, type RightsArticle } from "../schemas/rights.schema";
import { ArticleFeedback } from "./article-feedback";

const day = (iso: string) => new Date(`${iso}T12:00:00`);

/**
 * BR-2: title, "En bref", the sections, "Ce que dit la loi" with its sources, the related Escalia actions,
 * "vérifié le" and the disclaimer. The HTML comes from the BFF, which escapes raw HTML and unsafe links (BR-4).
 */
export async function RightsArticleView({ article }: { article: RightsArticle }) {
  const [t, format] = await Promise.all([getTranslations("rights.article"), getFormatter()]);
  return (
    <article className="space-y-6" lang={article.language === "en" ? "en-CA" : "fr-CA"}>
      <header className="space-y-2">
        <Link href="/droits" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
          {t("back")}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{article.title}</h1>
        <p className="text-muted-foreground text-sm">
          {t("verified", { date: format.dateTime(day(article.verifiedOn), "long") })}
          {article.review === "PENDING" ? <> · {t("pendingReview")}</> : null}
        </p>
      </header>

      {!article.translated && article.language === "fr" ? <Callout>{t("englishSoon")}</Callout> : null}
      {article.updatedOn ? (
        <Callout tone="warning">{t("updated", { date: format.dateTime(day(article.updatedOn), "long") })}</Callout>
      ) : null}

      <section aria-labelledby="brief" className="bg-muted/40 rounded-xl border p-4">
        <h2 id="brief" className="font-semibold">
          {t("brief")}
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {article.summary.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>

      {article.sections.length > 1 ? (
        <nav aria-label={t("toc")} className="text-sm">
          <ol className="flex flex-wrap gap-x-4 gap-y-1">
            {article.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="underline underline-offset-4">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div
        className="prose-rights [&_a]:underline [&_h2]:mt-6 [&_h2]:scroll-mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_p]:leading-7 [&_ul]:list-disc [&_ul]:pl-5"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: rendered by the BFF from CommonMark with raw HTML escaped and unsafe links dropped (BR-4)
        dangerouslySetInnerHTML={{ __html: article.html }}
      />

      {article.sources.length > 0 ? (
        <aside aria-labelledby="law" className="rounded-xl border p-4">
          <h2 id="law" className="flex items-center gap-2 font-semibold">
            <ScaleIcon aria-hidden className="size-4" />
            {t("law")}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {article.sources.map((source) => (
              <li key={source.citation}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-secondary text-secondary-foreground inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium"
                >
                  {source.citation}
                  <ExternalLinkIcon aria-hidden className="size-3" />
                  <span className="sr-only">{t("newTab")}</span>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}

      {article.actions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {article.actions.map((action) => (
            <Link key={action} href={actionHref(action, article.audience)} className={buttonVariants({})}>
              {t(`actions.${action}`)}
            </Link>
          ))}
        </div>
      ) : null}

      <LegalDisclaimer variant="information" />

      <ArticleFeedback articleId={article.id} version={article.version} />
    </article>
  );
}
