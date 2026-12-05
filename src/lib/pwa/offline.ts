/**
 * FR-TEN-01 BR-9 (PWA): which pages work offline, and the cache they live in. Only the tenant's own lease pages
 * are kept; nothing of the landlord's screens or of another person is ever cached.
 */

/** One cache for the pages of the person signed in; it is emptied when that changes. */
export const PAGES_CACHE = "escalia-tenant-pages-v1";
/** Built files never change for a given name, so they can be kept across sign-ins. */
export const ASSETS_CACHE = "escalia-assets-v1";
/**
 * FR-TEN-06 BR-9, AC-4: "Mes droits" is the same for everyone and holds nobody's data, so it has its own cache,
 * kept across sign-ins.
 */
export const PUBLIC_CACHE = "escalia-public-pages-v1";
/** The session the page cache was filled for (localStorage key). */
export const CACHE_OWNER_KEY = "escalia.offline.session";

const LOCALE_PREFIX = /^\/(fr-CA|en-CA)(?=\/|$)/;

/** `/tenant` and `/tenant/{leaseId}`, with or without a locale prefix: the pages a party may read offline. */
export function isOfflinePage(pathname: string): boolean {
  const path = pathname.replace(LOCALE_PREFIX, "") || "/";
  return /^\/tenant(\/[0-9a-f-]{36})?\/?$/.test(path);
}

/** `/droits` and `/droits/{articleId}`, with or without a locale prefix: the public guide, readable offline. */
export function isPublicOfflinePage(pathname: string): boolean {
  const path = pathname.replace(LOCALE_PREFIX, "") || "/";
  return /^\/droits(\/[a-z-]{2,60})?\/?$/.test(path);
}

/** Built JavaScript, CSS, fonts and media of the app shell. */
export function isBuildAsset(pathname: string): boolean {
  return pathname.startsWith("/_next/static/") || pathname.startsWith("/branding/");
}

/** True when the page cache belongs to someone else (another sign-in) or to nobody. */
export function cacheBelongsToSomeoneElse(stored: string | null, current: string | null): boolean {
  return stored !== current;
}
