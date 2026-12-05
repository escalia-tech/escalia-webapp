import { describe, expect, it } from "vitest";

import { SETUP_STEP_SCREEN } from "@/features/dashboard/schemas/setup-steps";

import { existsSync } from "node:fs";
import { join } from "node:path";

const APP = join(process.cwd(), "src/app/[locale]/(app)");

describe("the setup checklist (FR-PORT-05 BR-6)", () => {
  it("sends every step to a screen that exists", () => {
    for (const [step, path] of Object.entries(SETUP_STEP_SCREEN)) {
      expect(existsSync(join(APP, path, "page.tsx")), `${step} → ${path}`).toBe(true);
    }
  });
});
