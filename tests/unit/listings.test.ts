import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  isId,
  isSlug,
  listingProblem,
  parseListing,
  parsePhoto,
  parseRent,
  refusalMessage,
  rentField,
} from "@/features/listings/schemas/listings.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const UNIT = "0197a000-0000-7000-8000-000000000005";
const LISTING = "0197a000-0000-7000-8000-000000000009";
const PHOTO = "0197a000-0000-7000-8000-00000000000a";
const BUILDING = "0197a000-0000-7000-8000-000000000001";
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(key, one);
  }
  return data;
};
const facts = {
  type: "FOUR_AND_HALF",
  rooms: 4.5,
  included: ["HEATING"],
  parking: "NONE",
  storage: "NONE",
  street: "rue Saint-Denis",
  city: "Montréal",
};
const listing = {
  id: LISTING,
  unitId: UNIT,
  unitLabel: "2",
  buildingId: BUILDING,
  slug: "abcdefghij",
  state: "DRAFT",
  titleFr: "Beau 4 ½",
  descriptionFr: "",
  showExactAddress: false,
  criteria: [],
  facts,
  photos: [],
  warnings: [],
  views: 0,
};
const summary = (state: string, unitId = UNIT) => ({
  id: LISTING,
  unitId,
  unitLabel: "2",
  state,
  titleFr: "Beau 4 ½",
  views: 3,
});
const valid = {
  titleFr: "Beau 4 ½",
  descriptionFr: "Lumineux",
  rent: "1 550,50",
  availableOn: "2027-07-01",
};
const image = (size = 3) => new File([new Uint8Array(size)], "a.png", { type: "image/png" });

describe("listings (FR-APP-01)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
    env.bffBaseUrl = "http://bff.test";
  });

  it("reads an amount in dollars as cents", () => {
    expect(parseRent("1 550,50 $")).toBe(155050);
    expect(parseRent("1550.5")).toBe(155050);
    expect(parseRent("0")).toBeUndefined();
    expect(parseRent("abc")).toBeUndefined();
    expect(rentField(155000)).toBe("1550.00");
    expect(rentField(null)).toBe("");
    expect(isId(UNIT)).toBe(true);
    expect(isId("nope")).toBe(false);
    expect(isSlug("abcdefghij")).toBe(true);
    expect(isSlug("ABC")).toBe(false);
  });

  it("reads the offer form with the criteria in their order", () => {
    const parsed = parseListing(
      form({ ...valid, showExactAddress: "on", criteria: ["SUFFICIENT_INCOME", "RENT_ON_TIME_12_MONTHS", "NOPE"] }),
    );
    expect(parsed).toEqual({
      ok: true,
      body: {
        titleFr: "Beau 4 ½",
        titleEn: null,
        descriptionFr: "Lumineux",
        descriptionEn: null,
        rentCents: 155050,
        availableOn: "2027-07-01",
        showExactAddress: true,
        criteria: ["RENT_ON_TIME_12_MONTHS", "SUFFICIENT_INCOME"],
      },
    });
    const english = parseListing(form({ ...valid, titleEn: "Nice", descriptionEn: "Bright" }));
    expect(english.ok && english.body).toMatchObject({ titleEn: "Nice", descriptionEn: "Bright", criteria: [] });
  });

  it("refuses what the core would refuse", () => {
    expect(parseListing(form({ ...valid, titleFr: " " }))).toEqual({ ok: false, reason: "title" });
    expect(parseListing(form({ ...valid, titleFr: "x".repeat(81) }))).toEqual({ ok: false, reason: "title" });
    expect(parseListing(form({ ...valid, titleEn: "x".repeat(81) }))).toEqual({ ok: false, reason: "title" });
    expect(parseListing(form({ ...valid, descriptionFr: "x".repeat(3001) }))).toEqual({
      ok: false,
      reason: "description",
    });
    expect(parseListing(form({ ...valid, descriptionEn: "x".repeat(3001) }))).toEqual({
      ok: false,
      reason: "description",
    });
    expect(parseListing(form({ ...valid, rent: "" }))).toEqual({ ok: false, reason: "rent" });
    expect(parseListing(form({ ...valid, availableOn: "soon" }))).toEqual({ ok: false, reason: "date" });
    expect(parseListing(form({ ...valid, availableOn: "2027-13-45" }))).toEqual({ ok: false, reason: "date" });
    expect(parseListing(new FormData())).toEqual({ ok: false, reason: "title" });
  });

  it("reads the photo form: an image with its description", () => {
    const ok = parsePhoto(photoForm());
    expect(ok.ok).toBe(true);
    const fr = parsePhoto(photoForm({ altTextEn: "" }));
    expect(fr.ok && fr.body.get("altTextEn")).toBeNull();
    expect(parsePhoto(new FormData())).toEqual({ ok: false, reason: "photo" });
    expect(parsePhoto(photoForm({ file: image(0) }))).toEqual({ ok: false, reason: "photo" });
    expect(parsePhoto(photoForm({ file: image(10 * 1024 * 1024 + 1) }))).toEqual({ ok: false, reason: "photo" });
    expect(parsePhoto(photoForm({ altTextFr: "" }))).toEqual({ ok: false, reason: "alt" });
    expect(parsePhoto(photoForm({ altTextFr: "x".repeat(201) }))).toEqual({ ok: false, reason: "alt" });
    expect(parsePhoto(photoForm({ altTextEn: "x".repeat(201) }))).toEqual({ ok: false, reason: "alt" });
  });

  it("names what went wrong", () => {
    expect(listingProblem({ status: "done" })).toBeUndefined();
    expect(listingProblem({ status: "invalid", reason: "rent" })).toBe("rent");
    expect(listingProblem({ status: "refused", message: "non" })).toBe("refused");
    expect(refusalMessage({ status: "refused", message: "non" })).toBe("non");
    expect(refusalMessage({ status: "done" })).toBeUndefined();
  });

  it("finds the open listing of a unit, null when it has none, undefined when unreadable", async () => {
    const { fetchUnitListing } = await import("@/features/listings/server/listings.service");
    const fetcher = vi.fn(async (url: unknown) =>
      String(url).endsWith("/pages/listings")
        ? new Response(JSON.stringify({ items: [summary("CLOSED"), summary("PUBLISHED")] }))
        : new Response(JSON.stringify(listing)),
    );
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchUnitListing(UNIT, "fr-CA"))?.id).toBe(LISTING);
    expect(fetcher.mock.calls.map((call) => String(call[0]).replace("http://bff.test", ""))).toEqual([
      "/pages/listings",
      `/pages/listings/${LISTING}`,
    ]);
    vi.stubGlobal("fetch", answer(200, { items: [summary("CLOSED"), summary("DRAFT", BUILDING)] }));
    expect(await fetchUnitListing(UNIT, "fr-CA")).toBeNull();
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchUnitListing(UNIT, "fr-CA")).toBeUndefined();
  });

  it("reads the public page in the language asked for, and not a bad slug", async () => {
    const { fetchPublicListing } = await import("@/features/listings/server/listings.service");
    const page = {
      slug: "abcdefghij",
      available: true,
      language: "en",
      hasEnglish: true,
      title: "Nice",
      description: "Bright",
      rentCents: 155000,
      availableOn: "2027-07-01",
      criteria: [],
      facts,
      photos: [{ position: 1, alt: "Living room" }],
    };
    const fetcher = answer(200, page);
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchPublicListing("abcdefghij", "en-CA", true)).title).toBe("Nice");
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/pages/public/listings/abcdefghij?language=en");
    await fetchPublicListing("abcdefghij", "fr-CA", false);
    expect(String(fetcher.mock.calls[1]?.[0])).toContain("language=fr");
    await fetchPublicListing("../x", "fr-CA", false);
    expect(String(fetcher.mock.calls[2]?.[0])).toContain("/pages/public/listings/invalid");
  });

  it("sends each action to the BFF and refuses a bad identifier before it", async () => {
    const service = await import("@/features/listings/server/listings.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    const path = (index: number) => String(fetcher.mock.calls[index]?.[0]).replace("http://bff.test", "");
    expect(await service.createListing(UNIT, "fr-CA")).toEqual({ status: "done" });
    expect(await service.updateListing(LISTING, form(valid), "fr-CA")).toEqual({ status: "done" });
    expect(await service.addPhoto(LISTING, photoForm(), "fr-CA")).toEqual({ status: "done" });
    expect(await service.removePhoto(LISTING, PHOTO, "fr-CA")).toEqual({ status: "done" });
    expect(await service.publishListing(LISTING, true, "fr-CA")).toEqual({ status: "done" });
    expect(await service.pauseListing(LISTING, "fr-CA")).toEqual({ status: "done" });
    expect(await service.closeListing(LISTING, true, "fr-CA")).toEqual({ status: "done" });
    expect([0, 1, 2, 3, 4, 5, 6].map(path)).toEqual([
      `/actions/create-listing/${UNIT}`,
      `/actions/update-listing/${LISTING}`,
      `/actions/add-listing-photo/${LISTING}`,
      `/actions/remove-listing-photo/${LISTING}/${PHOTO}`,
      `/actions/publish-listing/${LISTING}`,
      `/actions/pause-listing/${LISTING}`,
      `/actions/close-listing/${LISTING}`,
    ]);
    const calls = fetcher.mock.calls.length;
    expect(await service.createListing("x", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.updateListing("x", form(valid), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.updateListing(LISTING, form({ ...valid, rent: "" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "rent",
    });
    expect(await service.addPhoto("x", photoForm(), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.addPhoto(LISTING, new FormData(), "fr-CA")).toEqual({ status: "invalid", reason: "photo" });
    expect(await service.removePhoto("x", PHOTO, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.removePhoto(LISTING, "x", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.publishListing("x", true, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.pauseListing("x", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.closeListing("x", false, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(fetcher.mock.calls.length).toBe(calls);
  });

  it("tells the landlord why the core refused", async () => {
    const { publishListing } = await import("@/features/listings/server/listings.service");
    vi.stubGlobal("fetch", answer(422, { code: "listing.warnings", detail: "Confirmez" }));
    expect(await publishListing(LISTING, false, "fr-CA")).toMatchObject({ status: "refused", message: "Confirmez" });
  });

  it("refreshes the unit page only when an action worked", async () => {
    const actions = await import("@/features/listings/server/listings.actions");
    vi.stubGlobal("fetch", answer(200, {}));
    await actions.createListingAction(UNIT);
    await actions.updateListingAction(LISTING, form(valid));
    await actions.addPhotoAction(LISTING, photoForm());
    await actions.removePhotoAction(LISTING, PHOTO);
    await actions.publishListingAction(LISTING, true);
    await actions.pauseListingAction(LISTING);
    await actions.closeListingAction(LISTING, false);
    expect(revalidatePath).toHaveBeenCalledTimes(7);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/units/[unitId]", "page");
    revalidatePath.mockClear();
    expect(await actions.pauseListingAction("x")).toEqual({ status: "invalid", reason: "id" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes on only an image of a published listing", async () => {
    const { fetchListingPhoto } = await import("@/features/listings/server/listing-photo");
    const query = (slug: string | null, position: string | null) => {
      const params = new URLSearchParams();
      if (slug !== null) params.set("slug", slug);
      if (position !== null) params.set("position", position);
      return params;
    };
    const png = vi.fn(async (..._args: unknown[]) => new Response("png", { headers: { "content-type": "image/png" } }));
    const done = await fetchListingPhoto(query("abcdefghij", "1"), png as unknown as typeof fetch);
    expect(done.status).toBe(200);
    expect(done.headers.get("x-content-type-options")).toBe("nosniff");
    expect(String(png.mock.calls[0]?.[0])).toBe("http://bff.test/pages/public/listings/abcdefghij/photos/1");
    for (const bad of [query(null, "1"), query("abcdefghij", null), query("ABC", "1"), query("abcdefghij", "21")]) {
      expect((await fetchListingPhoto(bad, png as unknown as typeof fetch)).status).toBe(404);
    }
    env.bffBaseUrl = undefined;
    expect((await fetchListingPhoto(query("abcdefghij", "1"), png as unknown as typeof fetch)).status).toBe(404);
    env.bffBaseUrl = "http://bff.test";
    const status = (code: number, type?: string) =>
      vi.fn(
        async (..._args: unknown[]) =>
          new Response("x", { status: code, headers: type ? { "content-type": type } : {} }),
      ) as unknown as typeof fetch;
    expect((await fetchListingPhoto(query("abcdefghij", "1"), status(404))).status).toBe(404);
    expect((await fetchListingPhoto(query("abcdefghij", "1"), status(500))).status).toBe(502);
    expect((await fetchListingPhoto(query("abcdefghij", "1"), status(200, "text/html"))).status).toBe(502);
    expect((await fetchListingPhoto(query("abcdefghij", "1"), status(200))).status).toBe(502);
  });

  it("serves the photo through the route", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("jpg", { headers: { "content-type": "image/jpeg" } })),
    );
    const { GET } = await import("@/app/api/bff/listings/photo/route");
    const response = await GET(new Request("http://web.test/api/bff/listings/photo?slug=abcdefghij&position=2"));
    expect(response.headers.get("content-type")).toBe("image/jpeg");
  });
});

function photoForm(over: { file?: File; altTextFr?: string; altTextEn?: string } = {}): FormData {
  const data = new FormData();
  data.set("file", over.file ?? image());
  data.set("altTextFr", over.altTextFr ?? "Salon");
  data.set("altTextEn", over.altTextEn ?? "Living room");
  return data;
}
