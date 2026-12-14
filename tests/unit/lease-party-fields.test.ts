import { describe, expect, it } from "vitest";

import { leasePartyFieldError } from "@/features/leases/schemas/leases.schema";

describe("lease party field errors", () => {
  it("associates each validation reason with the fields that can fix it", () => {
    expect(leasePartyFieldError("name", "legalName")).toBe(true);
    expect(leasePartyFieldError("share", "share")).toBe(true);
    expect(leasePartyFieldError("amount", "guaranteeAmount")).toBe(true);
    expect(leasePartyFieldError("role", "legalName")).toBe(false);
    expect(leasePartyFieldError("name", "share")).toBe(false);
    expect(leasePartyFieldError(undefined, "legalName")).toBe(false);
  });
});
