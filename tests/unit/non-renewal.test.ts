import { beforeEach, describe, expect, it, vi } from "vitest";

import { tenantNonRenewalSchema } from "@/features/non-renewal/schemas/non-renewal.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined, nodeEnv: "test" };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LEASE = "0197a000-0000-7000-8000-0000000000f2";
const VIEW = {
  leaseId: LEASE,
  available: true,
  termEndsOn: "2027-06-30",
  windowStart: "2027-01-01",
  windowEnd: "2027-03-31",
  inWindowToday: false,
};
const notice = (warning?: string) => ({
  ...VIEW,
  notice: {
    id: "e",
    type: "NON_RENEWAL_BY_TENANT",
    state: "OPEN",
    receivedOn: "2027-04-30",
    effectiveOn: "2027-07-01",
    ...(warning ? { warning } : {}),
  },
});
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  revalidatePath.mockClear();
  vi.unstubAllGlobals();
});

describe("FR-LEASE-06 BR-5: the tenant's non-renewal notice", () => {
  it("reads the window, and an indeterminate lease with nothing to end", () => {
    expect(tenantNonRenewalSchema.parse(VIEW).windowEnd).toBe("2027-03-31");
    expect(tenantNonRenewalSchema.parse({ leaseId: LEASE, available: false }).notice).toBeUndefined();
  });

  it("reads the page; an occupant or a guarantor (404) has nothing to show", async () => {
    const { fetchTenantNonRenewal } = await import("@/features/non-renewal/server/non-renewal.service");
    const read = answer(200, VIEW);
    vi.stubGlobal("fetch", read);
    expect((await fetchTenantNonRenewal(LEASE, "fr-CA"))?.windowStart).toBe("2027-01-01");
    expect(String(read.mock.calls[0]?.[0])).toBe(`http://bff.test/pages/my-non-renewal?leaseId=${LEASE}`);
    vi.stubGlobal("fetch", answer(404, { code: "resource.not_found" }));
    expect(await fetchTenantNonRenewal(LEASE, "fr-CA")).toBeUndefined();
    expect(await fetchTenantNonRenewal("nope", "fr-CA")).toBeUndefined();
    vi.stubGlobal("fetch", answer(500, { code: "internal" }));
    await expect(fetchTenantNonRenewal(LEASE, "fr-CA")).rejects.toThrow();
  });

  it("FR-LEASE-06 AC-5: a late notice is accepted and flagged, the page refreshes; a refusal is relayed", async () => {
    const { giveNonRenewalNoticeAction } = await import("@/features/non-renewal/server/non-renewal.actions");
    const sent = answer(201, notice("OUTSIDE_NOTICE_WINDOW"));
    vi.stubGlobal("fetch", sent);
    expect(await giveNonRenewalNoticeAction(LEASE)).toEqual({ status: "done", late: true });
    expect(String(sent.mock.calls[0]?.[0])).toBe(`http://bff.test/actions/give-non-renewal-notice/${LEASE}`);
    expect(revalidatePath).toHaveBeenCalledTimes(1);

    vi.stubGlobal("fetch", answer(201, notice()));
    expect(await giveNonRenewalNoticeAction(LEASE)).toEqual({ status: "done", late: false });

    revalidatePath.mockClear();
    vi.stubGlobal(
      "fetch",
      answer(409, {
        code: "lease.non_renewal.already_given",
        detail: "Vous avez déjà donné votre avis de non-renouvellement.",
      }),
    );
    expect(await giveNonRenewalNoticeAction(LEASE)).toEqual({
      status: "refused",
      message: "Vous avez déjà donné votre avis de non-renouvellement.",
    });
    expect(await giveNonRenewalNoticeAction("nope")).toEqual({ status: "invalid" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("FR-REN-01 AC-6: the renewal deadlines as an .ics file", () => {
  it("relays the calendar as an attachment, never cached", async () => {
    const { fetchRenewalsIcs } = await import("@/features/leases/server/renewals.ics");
    const ics = vi.fn(async (..._args: unknown[]) => new Response("BEGIN:VCALENDAR\r\n", { status: 200 }));
    const file = await fetchRenewalsIcs(ics);
    expect(file.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(file.headers.get("cache-control")).toBe("no-store");
    expect(file.headers.get("content-disposition")).toBe('attachment; filename="renouvellements.ics"');
    expect(await file.text()).toBe("BEGIN:VCALENDAR\r\n");
    expect(String(ics.mock.calls[0]?.[0])).toBe("http://bff.test/actions/renewals.ics");
  });

  it("keeps 401 and 403, hides other failures behind 502, and serves nothing without a BFF", async () => {
    const { fetchRenewalsIcs } = await import("@/features/leases/server/renewals.ics");
    const status = (code: number) => vi.fn(async () => new Response(null, { status: code }));
    expect((await fetchRenewalsIcs(status(401))).status).toBe(401);
    expect((await fetchRenewalsIcs(status(403))).status).toBe(403);
    expect((await fetchRenewalsIcs(status(500))).status).toBe(502);
    env.bffBaseUrl = undefined;
    expect((await fetchRenewalsIcs(status(200))).status).toBe(404);
    env.bffBaseUrl = "http://bff.test";
  });
});
