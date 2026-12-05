import { describe, expect, it } from "vitest";

import { settle } from "@/server/bff-pages/sections";

describe("a page section loads on its own (UX audit PR-2)", () => {
  it("keeps the value, or marks the section as failed", async () => {
    expect(await settle(Promise.resolve(3))).toEqual({ ok: true, value: 3 });
    expect(await settle(undefined)).toEqual({ ok: true, value: undefined });
    expect(await settle(Promise.reject(new Error("down")))).toEqual({ ok: false });
  });
});
