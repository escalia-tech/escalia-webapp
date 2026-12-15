import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/health/live/route";

describe("liveness route", () => {
  it("returns process health without depending on runtime configuration", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ status: "ok", name: "escalia-webapp" });
  });
});
