import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  actionHref,
  articleForRule,
  fold,
  isArticleId,
  parseAudience,
  parseFeedback,
  type RightsEntry,
  searchArticles,
  telHref,
} from "@/features/rights/schemas/rights.schema";

const store = {
  toString: () => "XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) =>
    status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  );
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};

const guide = {
  audience: "TENANT",
  language: "fr",
  articles: [
    { id: "tenant-access", topic: "access", title: "L'accès au logement", summary: ["Un préavis de 24 heures."] },
    { id: "tenant-rent", topic: "rent", title: "Le loyer", summary: ["Payable le 1er du mois."], updatedOn: null },
  ],
  contacts: [
    {
      id: "911",
      group: "EMERGENCY",
      label: "Danger immédiat",
      phone: "911",
      source: "https://www.quebec.ca/",
      verifiedOn: "2026-12-04",
    },
  ],
};
const article = {
  id: "tenant-access",
  version: "abc123def456",
  topic: "access",
  audience: "TENANT",
  language: "fr",
  translated: false,
  title: "L'accès au logement",
  summary: ["Un préavis de 24 heures."],
  html: '<h2 id="le-preavis">Le préavis</h2>',
  sections: [{ id: "le-preavis", title: "Le préavis" }],
  sources: [{ citation: "C.c.Q., art. 1931", url: "https://www.legisquebec.gouv.qc.ca/" }],
  actions: ["VIEW_LEASE"],
  verifiedOn: "2026-12-04",
  review: "PENDING",
};

describe("the rights guide (FR-TEN-06)", () => {
  it("reads only article ids and the two audiences", () => {
    expect(isArticleId("tenant-rent-increase")).toBe(true);
    expect(isArticleId("../admin")).toBe(false);
    expect(isArticleId("other-rent")).toBe(false);
    expect(parseAudience("landlord")).toBe("LANDLORD");
    expect(parseAudience(["LANDLORD", "TENANT"])).toBe("LANDLORD");
    expect(parseAudience("x")).toBe("TENANT");
    expect(parseAudience(undefined)).toBe("TENANT");
  });

  it("searches titles and summaries, without accents or case", () => {
    const articles = guide.articles as RightsEntry[];
    expect(fold("Préavis")).toBe("preavis");
    expect(searchArticles(articles, "  ")).toHaveLength(2);
    expect(searchArticles(articles, "PREAVIS 24").map((one) => one.id)).toEqual(["tenant-access"]);
    expect(searchArticles(articles, "loyer mois").map((one) => one.id)).toEqual(["tenant-rent"]);
    expect(searchArticles(articles, "chauffage")).toEqual([]);
  });

  it("dials numbers as written", () => {
    expect(telHref("1 800 361-8003")).toBe("tel:+18003618003");
    expect(telHref("911")).toBe("tel:911");
    expect(telHref("514 873-2245")).toBe("tel:5148732245");
  });

  it("links a legal chip to the article on its rule, for the right side (BR-6)", () => {
    expect(articleForRule("entry.notice_hours", "TENANT")).toBe("tenant-access");
    expect(articleForRule("entry.urgent.max_per_30_days", "LANDLORD")).toBe("landlord-access");
    expect(articleForRule("works.major.notice_days", "TENANT")).toBe("tenant-access");
    expect(articleForRule("ledger.arrears_interest.allowed", "LANDLORD")).toBe("landlord-late-rent");
    expect(articleForRule("ledger.late_fee.allowed", "TENANT")).toBe("tenant-rent");
    expect(articleForRule("lease.deposit.allowed", "TENANT")).toBe("tenant-rent");
    expect(articleForRule("lease.copy_delivery_days", "LANDLORD")).toBe("landlord-lease");
    expect(articleForRule("renewal.tenant_reply_period", "TENANT")).toBe("tenant-rent-increase");
    expect(articleForRule("screening.consent", "TENANT")).toBeNull();
  });

  it("sends each action to its screen", () => {
    expect(actionHref("VIEW_RULES", "TENANT")).toBe("/rules");
    expect(actionHref("VIEW_LEASE", "TENANT")).toBe("/tenant");
    expect(actionHref("SIGNAL_PAYMENT", "LANDLORD")).toBe("/payments");
    expect(actionHref("VIEW_LEASE", "LANDLORD")).toBe("/leases");
  });

  it("checks the feedback: an answer, the version, at most 300 characters (BR-8)", () => {
    expect(parseFeedback(form({ helpful: "yes", version: "abc123def456" }))).toEqual({
      ok: true,
      body: { helpful: true, version: "abc123def456" },
    });
    expect(parseFeedback(form({ helpful: "no", version: "abc123def456", comment: "  Pas clair  " }))).toEqual({
      ok: true,
      body: { helpful: false, version: "abc123def456", comment: "Pas clair" },
    });
    expect(parseFeedback(form({ version: "abc123def456" }))).toEqual({ ok: false, reason: "helpful" });
    expect(parseFeedback(form({ helpful: "yes", version: "nope" }))).toEqual({ ok: false, reason: "version" });
    expect(parseFeedback(form({ helpful: "yes" }))).toEqual({ ok: false, reason: "version" });
    expect(parseFeedback(form({ helpful: "yes", version: "abc123def456", comment: "x".repeat(301) }))).toEqual({
      ok: false,
      reason: "comment",
    });
  });
});

describe("the rights guide, through the BFF", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    env.bffBaseUrl = "http://bff.test";
  });

  it("reads the public guide, the landlord's guide and an article", async () => {
    const service = await import("@/features/rights/server/rights.service");
    const fetcher = answer(200, guide);
    vi.stubGlobal("fetch", fetcher);
    expect((await service.fetchRightsGuide("TENANT", "fr-CA")).articles).toHaveLength(2);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("http://bff.test/pages/public/rights?audience=TENANT");
    await service.fetchLandlordGuide("fr-CA");
    expect(String(fetcher.mock.calls[1]?.[0])).toBe("http://bff.test/pages/help/rules");

    const one = answer(200, article);
    vi.stubGlobal("fetch", one);
    expect((await service.fetchRightsArticle("tenant-access", "fr-CA")).sections[0]?.id).toBe("le-preavis");
    await service.fetchRightsArticle("../x", "fr-CA");
    expect(String(one.mock.calls[1]?.[0])).toBe("http://bff.test/pages/public/rights/invalid");
  });

  it("sends the feedback, and refuses a malformed one without calling the BFF", async () => {
    const { rateArticleAction } = await import("@/features/rights/server/rights.actions");
    const fetcher = answer(204, null);
    vi.stubGlobal("fetch", fetcher);
    expect(await rateArticleAction("tenant-access", form({ helpful: "yes", version: "abc123def456" }))).toEqual({
      status: "done",
    });
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("http://bff.test/actions/public/rate-article/tenant-access");
    expect(await rateArticleAction("../x", form({ helpful: "yes", version: "abc123def456" }))).toEqual({
      status: "invalid",
    });
    expect(await rateArticleAction("tenant-access", form({}))).toEqual({ status: "invalid" });
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.stubGlobal("fetch", answer(404, { code: "rights.article_not_found", title: "Introuvable", status: 404 }));
    expect(await rateArticleAction("tenant-gone", form({ helpful: "no", version: "abc123def456" }))).toEqual({
      status: "failed",
    });
  });
});
