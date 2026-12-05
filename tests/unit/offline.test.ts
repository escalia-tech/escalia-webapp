import { describe, expect, it } from "vitest";

import {
  ASSETS_CACHE,
  CACHE_OWNER_KEY,
  cacheBelongsToSomeoneElse,
  isBuildAsset,
  isOfflinePage,
  isPublicOfflinePage,
  PAGES_CACHE,
  PUBLIC_CACHE,
} from "@/lib/pwa/offline";

import { readFileSync } from "node:fs";

const LEASE = "01a21ee5-6917-79c2-9c21-abfa3687e976";

describe("offline pages (FR-TEN-01 BR-9, AC-7)", () => {
  it("keeps only the tenant's own lease pages, with or without a locale", () => {
    for (const path of ["/tenant", "/tenant/", `/tenant/${LEASE}`, "/fr-CA/tenant", `/en-CA/tenant/${LEASE}`]) {
      expect(isOfflinePage(path)).toBe(true);
    }
    for (const path of ["/", "/fr-CA", "/dashboard", "/leases", `/leases/${LEASE}`, "/tenant/x/ledger", "/tenants"]) {
      expect(isOfflinePage(path)).toBe(false);
    }
  });

  it("keeps the app's built files and brand images", () => {
    expect(isBuildAsset("/_next/static/chunks/a.js")).toBe(true);
    expect(isBuildAsset("/branding/icons/escalia-icon.png")).toBe(true);
    expect(isBuildAsset("/api/bff/ledger/csv")).toBe(false);
  });

  it("empties the page cache when another sign-in, or none, filled it", () => {
    expect(cacheBelongsToSomeoneElse(null, "s1")).toBe(true);
    expect(cacheBelongsToSomeoneElse("s1", "s2")).toBe(true);
    expect(cacheBelongsToSomeoneElse("s1", "s1")).toBe(false);
    expect(CACHE_OWNER_KEY).toBe("escalia.offline.session");
  });

  it("uses the same cache names and page rule as the service worker", () => {
    const worker = readFileSync("public/sw.js", "utf8");
    expect(worker).toContain(`const PAGES_CACHE = "${PAGES_CACHE}"`);
    expect(worker).toContain(`const ASSETS_CACHE = "${ASSETS_CACHE}"`);
    expect(worker).toContain(String.raw`/^\/tenant(\/[0-9a-f-]{36})?\/?$/`);
    expect(worker).toContain(`const PUBLIC_CACHE = "${PUBLIC_CACHE}"`);
    expect(worker).toContain(String.raw`/^\/droits(\/[a-z-]{2,60})?\/?$/`);
  });

  it("keeps the public rights guide offline, nothing else of the public pages (FR-TEN-06 AC-4)", () => {
    for (const path of ["/droits", "/droits/tenant-access", "/fr-CA/droits/landlord-rent", "/droits/"]) {
      expect(isPublicOfflinePage(path)).toBe(true);
    }
    for (const path of ["/privacy", "/droits/x/y", "/l/abc", "/", "/fr-CA"]) {
      expect(isPublicOfflinePage(path)).toBe(false);
    }
  });

  it("declares an installable app that opens on the tenant's leases", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest).toMatchObject({ name: "Escalia", start_url: "/tenant", display: "standalone" });
    expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === "512x512")).toBe(true);
  });
});
