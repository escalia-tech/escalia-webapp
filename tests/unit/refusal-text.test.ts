import { describe, expect, it } from "vitest";

import { refusalText } from "@/server/bff-pages/refusal-text";

describe("refusalText", () => {
  it("uses the webapp's own text for a known problem code, in the page language", () => {
    expect(refusalText("arrears.case.not_paused", "Ce dossier n'est pas en pause.", "en-CA")).toBe(
      "This case is not paused.",
    );
    expect(refusalText("arrears.case.not_paused", "This case is not paused.", "fr-CA")).toBe(
      "Ce dossier n'est pas en pause.",
    );
  });

  it("falls back to French for a language the webapp does not offer", () => {
    expect(refusalText("arrears.case.not_paused", undefined, "de-DE")).toBe(
      refusalText("arrears.case.not_paused", undefined, "fr-CA"),
    );
  });

  it("keeps the core's detail for a code it does not hold, a partial code, a code too long, or no code", () => {
    expect(refusalText("nowhere.at_all", "Detail.", "en-CA")).toBe("Detail.");
    expect(refusalText("arrears.case", "Detail.", "en-CA")).toBe("Detail.");
    expect(refusalText("arrears.case.not_paused.more", "Detail.", "en-CA")).toBe("Detail.");
    expect(refusalText("toString", "Detail.", "en-CA")).toBe("Detail.");
    expect(refusalText(undefined, "Detail.", "en-CA")).toBe("Detail.");
    expect(refusalText(undefined, undefined, "en-CA")).toBeUndefined();
  });
});
