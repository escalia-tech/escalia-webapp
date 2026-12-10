import { expect, type Page } from "@playwright/test";

export const LOCALES = ["fr-CA", "en-CA"] as const;
export type Locale = (typeof LOCALES)[number];
export type Theme = "light" | "dark";

/**
 * The signed-in screens need the BFF: the demo is the seeded organization on the real stack (UX audit C4), not data
 * of the webapp. Set E2E_BFF_URL to a BFF in dev auth mode (escalia-e2e compose.e2e.yaml: http://localhost:8081).
 */
export const BFF_URL = process.env.E2E_BFF_URL ?? "";
export const NEEDS_BFF = "signed-in screens need a BFF in dev auth mode: set E2E_BFF_URL (escalia-e2e stack)";

/** Opens a demo session through the same endpoint the login screen uses (no credential involved). */
export async function enterDemo(page: Page, locale: Locale = "fr-CA") {
  const origin = `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`;
  const response = await page.request.post("/api/bff/demo/session", {
    data: { locale },
    headers: { origin, "content-type": "application/json" },
  });
  expect(response.ok(), "demo session entry").toBe(true);
}

/** Forces the explicit theme (not "system") before the first paint. */
export async function setTheme(page: Page, theme: Theme) {
  await page.addInitScript((value) => localStorage.setItem("escalia-theme", value), theme);
  await page.emulateMedia({ colorScheme: theme });
}

/** Waits for hydration + data so assertions and screenshots are stable. */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

export async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth, `${label}: horizontal overflow`).toBeLessThanOrEqual(overflow.clientWidth);
}

export const APP_ROUTES = [
  "dashboard",
  "buildings",
  "leases",
  "payments",
  "maintenance",
  "settings/profile",
  "settings/preferences",
  "settings/security",
  "settings/privacy",
  "settings/notifications",
  "dev/components",
] as const;

export const PUBLIC_ROUTES = [
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "session-expired",
  "privacy",
  "terms",
  "forbidden",
  "service-unavailable",
] as const;
