import "server-only";

import { z } from "zod";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type Audience,
  isArticleId,
  parseFeedback,
  type RightsArticle,
  type RightsGuide,
  rightsArticleSchema,
  rightsGuideSchema,
} from "../schemas/rights.schema";

/** "Mes droits": the topics and the emergency and help contacts, public (BR-9). */
export function fetchRightsGuide(audience: Audience, language: string): Promise<RightsGuide> {
  return fetchBffPage("rights.guide", "/pages/public/rights", rightsGuideSchema, {
    language,
    query: { audience },
  });
}

/** The landlord's side of the guide, in Help → "Règles en vigueur" (section 14, decision 2). */
export function fetchLandlordGuide(language: string): Promise<RightsGuide> {
  return fetchBffPage("rights.landlord", "/pages/help/rules", rightsGuideSchema, { language });
}

/** One article as safe HTML; an unknown id is a not-found error. */
export function fetchRightsArticle(articleId: string, language: string): Promise<RightsArticle> {
  return fetchBffPage(
    "rights.article",
    `/pages/public/rights/${isArticleId(articleId) ? articleId : "invalid"}`,
    rightsArticleSchema,
    { language },
  );
}

export type FeedbackOutcome = { status: "done" } | { status: "invalid" } | { status: "failed" };

/** BR-8: "Cet article vous a-t-il aidé ?", anonymous. */
export async function rateArticle(
  articleId: string,
  form: FormData,
  language: string,
  voteKey?: string,
): Promise<FeedbackOutcome> {
  const feedback = parseFeedback(form);
  if (!isArticleId(articleId) || !feedback.ok || (voteKey && !z.uuid().safeParse(voteKey).success))
    return { status: "invalid" };
  const result = await postBffAction(
    "rights.rate",
    voteKey ? `/actions/public/rate-article/${articleId}/${voteKey}` : `/actions/public/rate-article/${articleId}`,
    feedback.body,
    language,
  );
  return result.ok ? { status: "done" } : { status: "failed" };
}
