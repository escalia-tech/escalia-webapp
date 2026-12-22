import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * FR-ARR-05 AC-4: every screen of BR-3 that drafts a legal document or explains a rule shows the disclaimer.
 * Keep this list in step with BR-3 as screens are added.
 */
const SCREENS: Record<string, string> = {
  "FR-ARR-02 payment plan and FR-ARR-03 formal demand (drafts)":
    "src/features/arrears/components/arrears-preparation.tsx",
  "FR-ARR-02/03 signing, delivery and email": "src/features/arrears/components/arrears-workflow.tsx",
  "FR-MNT-04 entry notice (showings)": "src/features/showings/components/entry-forms.tsx",
  "FR-MNT-04 entry notice (repair visit)": "src/features/repairs/components/repair-forms.tsx",
  "FR-COM-03 building notice about works": "src/features/notices/components/notices-panel.tsx",
  "FR-DOC-03 letters": "src/features/leases/components/lease-letters-panel.tsx",
  "FR-REN-02 rent calculator": "src/features/leases/components/rent-calculator-form.tsx",
  "FR-REN-04 renewal notice (single lease)": "src/features/leases/components/renewal-notice-panel.tsx",
  "FR-REN-04 renewal notice (batch)": "src/features/leases/components/renewal-notice-batch.tsx",
  "FR-TEN-06 rights guide": "src/features/rights/components/rights-article.tsx",
};

describe("FR-ARR-05: the legal disclaimer on every BR-3 screen", () => {
  for (const [screen, file] of Object.entries(SCREENS)) {
    it(screen, () => {
      expect(readFileSync(join(process.cwd(), file), "utf8")).toMatch(
        /<LegalDisclaimer variant="(draft|information|long)"/,
      );
    });
  }

  it("FR-ARR-05 AC-4, FR-REN-04 AC-8: every current BR-3 screen renders the shared disclaimer", () => {
    for (const file of Object.values(SCREENS)) {
      expect(readFileSync(join(process.cwd(), file), "utf8")).toMatch(
        /<LegalDisclaimer variant="(draft|information|long)"/,
      );
    }
  });

  it("FR-ARR-03 AC-7: the demand draft and signed-workflow screens start with the disclaimer", () => {
    for (const [file, nextContent] of [
      ["src/features/arrears/components/arrears-preparation.tsx", "<Card>"],
      ["src/features/arrears/components/arrears-workflow.tsx", '{planProgress ? null : <p role="status">'],
    ]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      const disclaimer = source.indexOf('<LegalDisclaimer variant="draft" />');
      expect(disclaimer).toBeGreaterThanOrEqual(0);
      expect(disclaimer).toBeLessThan(source.indexOf(nextContent));
    }
  });

  it("FR-ARR-05 AC-1: the rent calculator keeps the disclaimer before its form content", () => {
    const source = readFileSync(join(process.cwd(), "src/features/leases/components/rent-calculator-form.tsx"), "utf8");
    const disclaimer = source.indexOf('<LegalDisclaimer variant="draft" />');
    const form = source.indexOf("<form");
    expect(disclaimer).toBeGreaterThanOrEqual(0);
    expect(disclaimer).toBeLessThan(form);
  });

  it("FR-JUR-02 BR-7: the legal chip's panel carries the disclaimer and the referral page", () => {
    const chip = readFileSync(join(process.cwd(), "src/components/legal/legal-chip.tsx"), "utf8");
    expect(chip).toContain('useTranslations("common.legalDisclaimer")');
    expect(chip).toContain('href="/legal-help"');
  });
});
