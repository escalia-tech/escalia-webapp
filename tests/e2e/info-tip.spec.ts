import { expect, test } from "@playwright/test";

import { enterDemo, settle } from "./helpers";

/** FR-UI-01 AC-1, AC-2: the "i" opens with a tap or the keyboard and gives the focus back. Axe covers AC-3 (a11y). */
test.describe("InfoTip", () => {
  test.beforeEach(async ({ page }) => {
    await enterDemo(page);
    await page.goto("/dev/components");
    await settle(page);
  });

  test("AC-2: Enter opens the text, Escape closes it and the focus stays on the button", async ({ page }) => {
    const tip = page.getByRole("button", { name: "Plus d'information : Clause G" });
    await tip.focus();
    await page.keyboard.press("Enter");
    const text = page.getByRole("note");
    await expect(text).toContainText("C.c.Q., art. 1896");
    await expect(tip).toBeFocused();
    await expect(tip).toHaveAttribute("aria-describedby", (await text.getAttribute("id")) ?? "missing");

    await page.keyboard.press("Escape");
    await expect(text).toBeHidden();
    await expect(tip).toBeFocused();
    await expect(tip).not.toHaveAttribute("aria-describedby");

    await page.keyboard.press("Space");
    await expect(page.getByRole("note")).toBeVisible();
  });

  test("AC-1: a tap opens the text, a tap outside closes it", async ({ page }) => {
    const tip = page.getByRole("button", { name: "Plus d'information : Crédit" });
    await tip.click();
    await expect(page.getByRole("note")).toContainText("payé en trop");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("note")).toBeHidden();
  });

  test("BR-1: the touch target is at least 44 px", async ({ page }) => {
    const tip = page.getByRole("button", { name: "Plus d'information : Clause G" });
    await expect(tip).toBeVisible();
    const box = await tip.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });
});
