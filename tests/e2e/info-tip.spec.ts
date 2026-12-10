import { expect, test } from "@playwright/test";

import { BFF_URL, enterDemo, NEEDS_BFF, settle } from "./helpers";

/** FR-UI-01 AC-1, AC-2 and BR-1 on the component gallery; axe covers AC-3 there (a11y project). */
test.describe("InfoTip", () => {
  test.skip(!BFF_URL, NEEDS_BFF);
  test.beforeEach(async ({ page }) => {
    await enterDemo(page);
    await page.goto("/dev/components");
    await settle(page);
  });

  test("AC-2: Enter opens the text, Escape closes it and gives the focus back", async ({ page }) => {
    const tip = page.getByRole("button", { name: "Plus d’information : Clause G" });
    await tip.focus();
    await page.keyboard.press("Enter");
    const text = page.getByRole("dialog");
    await expect(text).toContainText("C.c.Q., art. 1896");
    await expect(tip).toHaveAttribute("aria-describedby", (await text.getAttribute("id")) ?? "missing");

    await page.keyboard.press("Escape");
    await expect(text).toBeHidden();
    await expect(tip).toBeFocused();

    await page.keyboard.press("Space");
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("AC-1: a tap opens the text, a tap outside closes it", async ({ page }) => {
    await page.getByRole("button", { name: "Plus d’information : Crédit" }).click();
    await expect(page.getByRole("dialog")).toContainText("payé en trop");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("BR-1: the touch target is at least 44 px", async ({ page }) => {
    const tip = page.getByRole("button", { name: "Plus d’information : Clause G" });
    await expect(tip).toBeVisible();
    const box = await tip.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });
});
