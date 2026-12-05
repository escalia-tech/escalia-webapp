import { describe, expect, it } from "vitest";

import { leaseSectionOpen } from "@/features/leases/schemas/lease-sections";

describe("which lease sections open by themselves", () => {
  it("opens everything on a draft and on a lease ready to send", () => {
    for (const status of ["DRAFT", "READY"] as const) {
      expect(leaseSectionOpen(status, "parties")).toBe(true);
      expect(leaseSectionOpen(status, "signature")).toBe(true);
    }
  });

  it("opens the signature section while the lease waits for signature, and keeps parties closed", () => {
    expect(leaseSectionOpen("OUT_FOR_SIGNATURE", "signature")).toBe(true);
    expect(leaseSectionOpen("OUT_FOR_SIGNATURE", "parties")).toBe(false);
  });

  it("opens parties on an imported lease, where its signatures are confirmed", () => {
    expect(leaseSectionOpen("RECORDED", "parties")).toBe(true);
    expect(leaseSectionOpen("RECORDED", "signature")).toBe(false);
  });

  it("closes parties and signature once the lease is signed or running", () => {
    for (const status of ["SIGNED", "ACTIVE", "ENDED"] as const) {
      expect(leaseSectionOpen(status, "parties")).toBe(false);
      expect(leaseSectionOpen(status, "signature")).toBe(false);
    }
  });

  it("always opens money, communication and settings", () => {
    for (const status of ["DRAFT", "ACTIVE", "ENDED"] as const) {
      for (const section of ["money", "communication", "settings"] as const) {
        expect(leaseSectionOpen(status, section)).toBe(true);
      }
    }
  });
});
