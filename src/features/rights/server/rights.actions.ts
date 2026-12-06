"use server";

import { getLocale } from "next-intl/server";

import { type FeedbackOutcome, rateArticle } from "./rights.service";

export async function rateArticleAction(articleId: string, form: FormData, voteKey?: string): Promise<FeedbackOutcome> {
  return rateArticle(articleId, form, await getLocale(), voteKey);
}
