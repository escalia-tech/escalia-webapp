import { describe, expect, it } from "vitest";

import { parseAnnexForm } from "@/features/leases/schemas/bylaws.schema";

const pdf = () => new File(["%PDF"], "guarantee.pdf", { type: "application/pdf" });

describe("lease annex input", () => {
  it("keeps legacy submissions as OTHER", () => {
    const form = new FormData();
    form.set("file", pdf());
    form.set("title", "Parking rules");

    expect(parseAnnexForm(form)).toMatchObject({ ok: true, kind: "OTHER", title: "Parking rules" });
  });

  it("requires a valid guarantor id for a guarantee annex", () => {
    const form = new FormData();
    form.set("file", pdf());
    form.set("title", "Guarantee");
    form.set("kind", "GUARANTEE");

    expect(parseAnnexForm(form)).toEqual({ ok: false, reason: "annexGuarantor" });
    form.set("guarantorPersonId", "123e4567-e89b-12d3-a456-426614174000");
    expect(parseAnnexForm(form)).toMatchObject({
      ok: true,
      kind: "GUARANTEE",
      guarantorPersonId: "123e4567-e89b-12d3-a456-426614174000",
    });
  });

  it("rejects unknown annex kinds and guarantor ids on ordinary annexes", () => {
    const form = new FormData();
    form.set("file", pdf());
    form.set("title", "Annex");
    form.set("kind", "BYLAWS");
    expect(parseAnnexForm(form)).toEqual({ ok: false, reason: "annexKind" });
    form.set("kind", "OTHER");
    form.set("guarantorPersonId", "123e4567-e89b-12d3-a456-426614174000");
    expect(parseAnnexForm(form)).toEqual({ ok: false, reason: "annexGuarantor" });
  });
});
