import { z } from "zod";

/** FR-TEN-06: the rights guide of escalia-bff (`RightsGuide`, relayed from the core, and `RightsArticlePage`). */

export const AUDIENCES = ["TENANT", "LANDLORD"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const rightsContactSchema = z.object({
  id: z.string(),
  group: z.enum(["EMERGENCY", "HELP"]),
  label: z.string(),
  instruction: z.string().nullish(),
  phone: z.string().nullish(),
  url: z.url().nullish(),
  source: z.url(),
  verifiedOn: z.string(),
});
export type RightsContact = z.infer<typeof rightsContactSchema>;

export const rightsEntrySchema = z.object({
  id: z.string(),
  topic: z.string(),
  title: z.string(),
  summary: z.array(z.string()),
  updatedOn: z.string().nullish(),
});
export type RightsEntry = z.infer<typeof rightsEntrySchema>;

export const rightsGuideSchema = z.object({
  audience: z.enum(AUDIENCES),
  language: z.string(),
  articles: z.array(rightsEntrySchema),
  contacts: z.array(rightsContactSchema),
});
export type RightsGuide = z.infer<typeof rightsGuideSchema>;

export const RIGHTS_ACTIONS = [
  "REPORT_PROBLEM",
  "ANSWER_NOTICE",
  "SIGNAL_PAYMENT",
  "VIEW_LEASE",
  "VIEW_RULES",
] as const;
export type RightsAction = (typeof RIGHTS_ACTIONS)[number];

export const rightsArticleSchema = z.object({
  id: z.string(),
  version: z.string(),
  topic: z.string(),
  audience: z.enum(AUDIENCES),
  language: z.string(),
  translated: z.boolean(),
  title: z.string(),
  summary: z.array(z.string()),
  html: z.string(),
  sections: z.array(z.object({ id: z.string(), title: z.string() })),
  sources: z.array(z.object({ citation: z.string(), url: z.url() })),
  actions: z.array(z.enum(RIGHTS_ACTIONS)),
  verifiedOn: z.string(),
  updatedOn: z.string().nullish(),
  review: z.enum(["PENDING", "APPROVED"]),
});
export type RightsArticle = z.infer<typeof rightsArticleSchema>;

const ARTICLE_ID = /^(tenant|landlord)-[a-z-]{2,40}$/;

/** Article ids are short slugs; anything else never reaches the BFF. */
export function isArticleId(value: string): boolean {
  return ARTICLE_ID.test(value);
}

/** `?audience=LANDLORD` shows the landlord's side; anything else is the tenant's. */
export function parseAudience(value: string | string[] | undefined): Audience {
  const one = Array.isArray(value) ? value[0] : value;
  return one?.toUpperCase() === "LANDLORD" ? "LANDLORD" : "TENANT";
}

/** Lower case, without accents: "Préavis" matches "preavis". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** BR-3 search: every word of the query appears in the title or the "En bref" points. */
export function searchArticles(articles: RightsEntry[], query: string): RightsEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return articles;
  return articles.filter((article) => {
    const text = fold([article.title, ...article.summary].join(" "));
    return words.every((word) => text.includes(word));
  });
}

/** `tel:` link of a number as written ("1 800 361-8003" → "tel:+18003618003", "911" → "tel:911"). */
export function telHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? `tel:+${digits}` : `tel:${digits}`;
}

/** Topic of the guide that explains a rule, by its key's prefix (BR-6). The most specific prefix wins. */
const TOPIC_BY_RULE: ReadonlyArray<readonly [string, string]> = [
  ["entry.", "access"],
  ["works.major.", "access"],
  ["showing.", "access"],
  ["renewal.", "rent-increase"],
  ["assignment.", "leaving"],
  ["arrears.", "late-rent"],
  ["ledger.arrears_interest.", "late-rent"],
  ["ledger.", "rent"],
  ["rent.", "rent"],
  ["lease.postdated_cheques.", "rent"],
  ["lease.deposit.", "rent"],
  ["lease.advance_rent.", "rent"],
  ["lease.", "lease"],
  ["application.", "discrimination"],
];

/** The article of `audience` that explains the rule `key`, or null when no topic covers it. */
export function articleForRule(key: string, audience: Audience): string | null {
  const match = TOPIC_BY_RULE.filter(([prefix]) => key.startsWith(prefix)).sort((a, b) => b[0].length - a[0].length)[0];
  return match ? `${audience.toLowerCase()}-${match[1]}` : null;
}

export type FeedbackBody = { helpful: boolean; version: string; comment?: string };

/** BR-8: "Oui" or "Non", the article version and an optional comment of at most 300 characters. */
export function parseFeedback(
  form: FormData,
): { ok: true; body: FeedbackBody } | { ok: false; reason: "helpful" | "version" | "comment" } {
  const helpful = form.get("helpful");
  if (helpful !== "yes" && helpful !== "no") return { ok: false, reason: "helpful" };
  const version = form.get("version");
  if (typeof version !== "string" || !/^[0-9a-f]{12}$/.test(version)) return { ok: false, reason: "version" };
  const raw = form.get("comment");
  const comment = typeof raw === "string" ? raw.trim() : "";
  if (comment.length > 300) return { ok: false, reason: "comment" };
  return { ok: true, body: { helpful: helpful === "yes", version, ...(comment ? { comment } : {}) } };
}

/** Where an article's Escalia action leads (BR-2). A visitor without an account is asked to sign in first. */
export function actionHref(action: RightsAction, audience: Audience): `/${string}` {
  if (action === "VIEW_RULES") return "/rules";
  if (audience === "LANDLORD") return action === "SIGNAL_PAYMENT" ? "/payments" : "/leases";
  return "/tenant";
}
