import { describe, expect, it } from "vitest";

import { evidencePackInputSchema, evidencePackSchema } from "@/features/arrears/schemas/arrears.schema";

const ID = "0197a000-0000-7000-8000-000000000001";

describe("arrears evidence pack input", () => {
  it("keeps messages and other files explicit and defaults receipts on", () => {
    expect(evidencePackInputSchema.parse({ selectedMessageIds: [ID], selectedDocumentIds: [] })).toEqual({
      includeReceipts: true,
      selectedMessageIds: [ID],
      selectedDocumentIds: [],
    });
  });

  it("rejects repeated selections, out-of-order dates and selections over contract limits", () => {
    expect(evidencePackInputSchema.safeParse({ selectedMessageIds: [ID, ID], selectedDocumentIds: [] }).success).toBe(
      false,
    );
    expect(
      evidencePackInputSchema.safeParse({
        periodStart: "2026-12-02",
        periodEnd: "2026-12-01",
        selectedMessageIds: [],
        selectedDocumentIds: [],
      }).success,
    ).toBe(false);
    expect(
      evidencePackInputSchema.safeParse({
        selectedMessageIds: Array.from(
          { length: 201 },
          (_, index) => `0197a000-0000-7000-8000-${index.toString(16).padStart(12, "0")}`,
        ),
        selectedDocumentIds: [],
      }).success,
    ).toBe(false);
  });

  it("validates ready state metadata before showing a download", () => {
    const ready = {
      requestId: ID,
      state: "READY",
      documentId: ID,
      version: 1,
      sha256: "a".repeat(64),
      pageCount: 2,
      sizeBytes: 100,
      generatedAt: "2026-12-13T12:00:00Z",
    };
    expect(evidencePackSchema.safeParse(ready).success).toBe(true);
    expect(evidencePackSchema.safeParse({ ...ready, sha256: "bad" }).success).toBe(false);
    expect(evidencePackSchema.safeParse({ requestId: ID, state: "READY" }).success).toBe(false);
  });
});
