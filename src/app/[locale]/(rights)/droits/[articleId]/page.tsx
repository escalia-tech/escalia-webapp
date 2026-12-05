import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import { RightsArticleView } from "@/features/rights/components/rights-article";
import { fetchRightsArticle } from "@/features/rights/server/rights.service";
import { isApplicationError } from "@/lib/observability/errors/application-error";

type PageProps = { params: Promise<{ articleId: string }> };

async function load(articleId: string) {
  try {
    return await fetchRightsArticle(articleId, await getLocale());
  } catch (error) {
    if (isApplicationError(error) && error.code === "resource.not_found") notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = await load((await params).articleId);
  return {
    title: article.title,
    description: article.summary.join(" "),
    alternates: { canonical: `/droits/${article.id}` },
  };
}

export default async function Page({ params }: PageProps) {
  const article = await load((await params).articleId);
  return <RightsArticleView article={article} />;
}
