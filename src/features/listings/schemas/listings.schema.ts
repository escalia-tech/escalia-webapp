import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]{10}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const CRITERIA = ["RENT_ON_TIME_12_MONTHS", "FORMER_LANDLORD_REFERENCE", "SUFFICIENT_INCOME"] as const;
export type Criterion = (typeof CRITERIA)[number];

export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 3000;
export const ALT_MAX = 200;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

const criterionSchema = z.enum(CRITERIA);

const factsSchema = z.object({
  type: z.string(),
  rooms: z.number().nullish(),
  squareMetres: z.number().nullish(),
  included: z.array(z.string()),
  parking: z.string(),
  storage: z.string(),
  accessibility: z.array(z.string()).nullish(),
  street: z.string(),
  city: z.string(),
});
export type ListingFacts = z.infer<typeof factsSchema>;

const photoSchema = z.object({
  id: z.string(),
  position: z.number(),
  altTextFr: z.string(),
  altTextEn: z.string().nullish(),
});

const warningSchema = z.object({ field: z.enum(["TITLE", "DESCRIPTION"]), phrase: z.string() });

/** `Listing` of the core (FR-APP-01): what the landlord edits. */
export const listingSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  unitLabel: z.string(),
  buildingId: z.string(),
  slug: z.string(),
  state: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED"]),
  titleFr: z.string(),
  titleEn: z.string().nullish(),
  descriptionFr: z.string(),
  descriptionEn: z.string().nullish(),
  rentCents: z.number().nullish(),
  availableOn: z.string().nullish(),
  showExactAddress: z.boolean(),
  criteria: z.array(criterionSchema),
  facts: factsSchema,
  photos: z.array(photoSchema),
  warnings: z.array(warningSchema),
  closeReason: z.enum(["RENTED", "WITHDRAWN"]).nullish(),
  views: z.number(),
});
export type Listing = z.infer<typeof listingSchema>;

export const listingListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      unitId: z.string(),
      unitLabel: z.string(),
      state: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED"]),
      titleFr: z.string(),
      rentCents: z.number().nullish(),
      views: z.number(),
    }),
  ),
});

/** `PublicListing` of the core: what anyone with the link reads (BR-4, BR-10). */
export const publicListingSchema = z.object({
  slug: z.string(),
  available: z.boolean(),
  language: z.enum(["fr", "en"]),
  hasEnglish: z.boolean(),
  title: z.string(),
  description: z.string(),
  rentCents: z.number(),
  availableOn: z.string(),
  criteria: z.array(criterionSchema),
  facts: factsSchema,
  photos: z.array(z.object({ position: z.number(), alt: z.string() })),
});
export type PublicListing = z.infer<typeof publicListingSchema>;

export type ListingProblem = "title" | "description" | "rent" | "date" | "photo" | "alt" | "id";

export type ListingOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: ListingProblem }
  | { status: "refused"; message: string | undefined; code?: string | undefined };

export type Parse<T> = { ok: true; body: T } | { ok: false; reason: ListingProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** "1 550,50" or "1550.5" is 155050 cents; anything else, or nothing above zero, is refused. */
export function parseRent(value: string): number | undefined {
  const cleaned = value.replace(/[\s $]/g, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 ? cents : undefined;
}

export type ListingDraftBody = {
  titleFr: string;
  titleEn: string | null;
  descriptionFr: string;
  descriptionEn: string | null;
  rentCents: number;
  availableOn: string;
  showExactAddress: boolean;
  criteria: Criterion[];
};

/** Reads the offer form: a French title (80) and description (3,000), a rent, a date, the criteria (BR-3, BR-6). */
export function parseListing(form: FormData): Parse<ListingDraftBody> {
  const titleFr = text(form, "titleFr");
  if (titleFr.length === 0 || titleFr.length > TITLE_MAX) return { ok: false, reason: "title" };
  const titleEn = text(form, "titleEn");
  if (titleEn.length > TITLE_MAX) return { ok: false, reason: "title" };
  const descriptionFr = text(form, "descriptionFr");
  const descriptionEn = text(form, "descriptionEn");
  if (descriptionFr.length > DESCRIPTION_MAX || descriptionEn.length > DESCRIPTION_MAX) {
    return { ok: false, reason: "description" };
  }
  const rentCents = parseRent(text(form, "rent"));
  if (rentCents === undefined) return { ok: false, reason: "rent" };
  const availableOn = text(form, "availableOn");
  if (!DAY.test(availableOn) || Number.isNaN(Date.parse(availableOn))) return { ok: false, reason: "date" };
  const chosen = new Set(form.getAll("criteria"));
  return {
    ok: true,
    body: {
      titleFr,
      titleEn: titleEn || null,
      descriptionFr,
      descriptionEn: descriptionEn || null,
      rentCents,
      availableOn,
      showExactAddress: form.get("showExactAddress") === "on",
      criteria: CRITERIA.filter((one) => chosen.has(one)),
    },
  };
}

/** Reads the photo form: an image of at most 10 MB with a description (BR-3, alt text required). */
export function parsePhoto(form: FormData): Parse<FormData> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > PHOTO_MAX_BYTES) return { ok: false, reason: "photo" };
  const altTextFr = text(form, "altTextFr");
  if (altTextFr.length === 0 || altTextFr.length > ALT_MAX) return { ok: false, reason: "alt" };
  const altTextEn = text(form, "altTextEn");
  if (altTextEn.length > ALT_MAX) return { ok: false, reason: "alt" };
  const body = new FormData();
  body.set("file", file);
  body.set("altTextFr", altTextFr);
  if (altTextEn) body.set("altTextEn", altTextEn);
  return { ok: true, body };
}

export function isId(value: string): boolean {
  return ID.test(value);
}

export function isSlug(value: string): boolean {
  return SLUG.test(value);
}

/** The translation key (under `listings.problems`) of what went wrong, or undefined when nothing did. */
export function listingProblem(outcome: ListingOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  return outcome.status === "invalid" ? outcome.reason : "refused";
}

/** The amount as a form shows it: "1550.00" for 155000 cents, empty when there is none. */
export function rentField(cents: number | null | undefined): string {
  return cents ? (cents / 100).toFixed(2) : "";
}

/** The sentence of the core when it refused, so the landlord reads why (it is already localized). */
export function refusalMessage(outcome: ListingOutcome): string | undefined {
  return outcome.status === "refused" ? outcome.message : undefined;
}
