import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  dataExportsSchema,
  formatSize,
  isDownloadable,
  isWorking,
} from "@/features/data-export/schemas/data-export.schema";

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

const ID = "0197a000-0000-7000-8000-0000000000f1";
const NOW = new Date("2027-03-12T12:00:00Z");
const DONE = {
  id: ID,
  state: "DONE" as const,
  requestedAt: "2027-03-10T15:00:00Z",
  completedAt: "2027-03-10T15:01:00Z",
  expiresAt: "2027-03-17T15:01:00Z",
  sizeBytes: 2048,
};
const answer = (status: number, body: BodyInit | null) =>
  vi.fn(async (..._args: unknown[]) => new Response(body, { status }));

beforeEach(() => {
  revalidatePath.mockClear();
  vi.unstubAllGlobals();
  env.bffBaseUrl = "http://bff.test";
});

describe("FR-TEN-07 BR-5: Télécharger mes données", () => {
  it("only a built export within its 7 days downloads; one being built keeps the page refreshing", () => {
    expect(isDownloadable(DONE, NOW)).toBe(true);
    expect(isDownloadable(DONE, new Date("2027-03-18T00:00:00Z"))).toBe(false);
    expect(isDownloadable({ ...DONE, state: "FAILED" }, NOW)).toBe(false);
    expect(isDownloadable({ ...DONE, expiresAt: null }, NOW)).toBe(false);

    const list = dataExportsSchema.parse({ items: [DONE], nextAllowedAt: "2027-03-11T15:00:00Z" });
    expect(isWorking(list)).toBe(false);
    expect(isWorking({ items: [{ ...DONE, state: "IN_PROGRESS" }] })).toBe(true);
    expect(isWorking({ items: [{ ...DONE, state: "RECEIVED" }] })).toBe(true);
  });

  it("sizes read as KB or MB", () => {
    expect(formatSize(2048, "en-CA")).toBe("2 KB");
    expect(formatSize(3 * 1024 * 1024 + 512 * 1024, "en-CA")).toBe("3.5 MB");
    expect(formatSize(0, "en-CA")).toBe("0.1 KB");
  });

  it("asks for an export and refreshes the privacy page; the 24-hour refusal comes back as the core's message", async () => {
    const { requestDataExportAction } = await import("@/features/data-export/server/data-export.actions");
    const sent = answer(202, JSON.stringify({ ...DONE, state: "RECEIVED" }));
    vi.stubGlobal("fetch", sent);
    expect(await requestDataExportAction()).toEqual({ status: "done" });
    expect(String(sent.mock.calls[0]?.[0])).toBe("http://bff.test/actions/request-data-export");
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/settings/privacy", "page");

    revalidatePath.mockClear();
    vi.stubGlobal(
      "fetch",
      answer(409, JSON.stringify({ code: "documents.data_export.too_soon", detail: "Réessayez le 11 mars." })),
    );
    expect(await requestDataExportAction()).toEqual({ status: "refused", message: "Réessayez le 11 mars." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("streams the ZIP never cached, and refuses a bad id or another person's export", async () => {
    const { fetchDataExportFile } = await import("@/features/data-export/server/data-export.service");
    const zip = answer(200, "PK");
    const response = await fetchDataExportFile(new URLSearchParams({ id: ID }), zip);
    expect(String(zip.mock.calls[0]?.[0])).toBe(`http://bff.test/pages/me/data-exports/${ID}/file`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(await response.text()).toBe("PK");

    expect((await fetchDataExportFile(new URLSearchParams({ id: "../x" }), zip)).status).toBe(404);
    expect((await fetchDataExportFile(new URLSearchParams({ id: ID }), answer(404, null))).status).toBe(404);
    expect((await fetchDataExportFile(new URLSearchParams({ id: ID }), answer(500, null))).status).toBe(502);
    env.bffBaseUrl = undefined;
    expect((await fetchDataExportFile(new URLSearchParams({ id: ID }), zip)).status).toBe(404);
  });
});
