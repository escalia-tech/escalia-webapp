import { NextRequest, NextResponse } from "next/server";

import createIntlMiddleware from "next-intl/middleware";

import { routing } from "@/i18n/routing";
import { COOKIE_NAMES, ONE_YEAR_SECONDS } from "@/lib/cookies";
import { parseLegacyLocalePrefix } from "@/lib/legacy-locale-path";
import {
  CORRELATION_ID_HEADER,
  formatTraceparent,
  resolveCorrelationId,
  resolveTraceContext,
  TRACEPARENT_HEADER,
} from "@/lib/observability/tracing/correlation";
import { PATH_HEADER } from "@/lib/return-to";
import { THIRD_PARTY_STYLE_HASHES } from "@/lib/security/style-hashes";

const handleI18n = createIntlMiddleware(routing);

/**
 * Next.js 16 `proxy` (formerly middleware). Runs for page requests only (the BFF under /api is excluded):
 *  - redirects legacy locale-prefixed URLs to clean paths (compatibility, no loop);
 *  - assigns/validates the correlation id and trace context and forwards them to the server render;
 *  - generates the per-request CSP nonce (pages therefore render dynamically);
 *  - delegates clean URL routing to next-intl (`localePrefix: "never"`).
 * It deliberately performs NO authorisation: access control lives in server layouts and BFF handlers.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether the page may ask the browser to upgrade its requests to HTTPS. Not for plain HTTP on a loopback host
 * (the e2e stack, a local production build): Chromium and Firefox exempt loopback from the upgrade, but WebKit
 * does not, so it would fetch every style and script from https://localhost and render the page unstyled.
 * The host and scheme are the ones the browser used (Host, X-Forwarded-Proto): behind the standalone server,
 * `nextUrl` carries the address the server listens on, not the one the browser asked for.
 */
export function upgradesInsecureRequests(request: NextRequest): boolean {
  const scheme =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || request.nextUrl.protocol.slice(0, -1);
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (!URL.canParse(`http://${host}`)) return true;
  const { hostname } = new URL(`http://${host}`);
  const loopback = LOOPBACK_HOSTS.has(hostname) || hostname.endsWith(".localhost");
  return !(scheme === "http" && loopback);
}

/**
 * M2: the origins the browser sends vault files to (Tisseria Media's storage), space separated, from
 * ESCALIA_MEDIA_UPLOAD_ORIGINS. Anything that is not a plain http(s) origin is left out.
 */
export function mediaUploadOrigins(value: string | undefined): string {
  const origins = (value ?? "")
    .split(/\s+/)
    .filter((origin) => URL.canParse(origin))
    .map((origin) => new URL(origin))
    .filter((url) => (url.protocol === "https:" || url.protocol === "http:") && url.pathname === "/" && !url.search)
    .map((url) => url.origin);
  return [...new Set(origins)].map((origin) => ` ${origin}`).join("");
}

function buildCsp(nonce: string, upgradeInsecure: boolean): string {
  const isDev = process.env.NODE_ENV === "development";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    isDev
      ? "style-src 'self' 'unsafe-inline'"
      : `style-src 'self' 'nonce-${nonce}' '${THIRD_PARTY_STYLE_HASHES.sonner}' '${THIRD_PARTY_STYLE_HASHES.emptyStyle}'`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' blob: data:`,
    "font-src 'self'",
    `connect-src 'self'${mediaUploadOrigins(process.env.ESCALIA_MEDIA_UPLOAD_ORIGINS)}${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    // The service worker of the tenant pages (FR-TEN-01 BR-9): 'strict-dynamic' would otherwise refuse it.
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(!isDev && upgradeInsecure ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const legacy = parseLegacyLocalePrefix(pathname);
  if (legacy) {
    const target = new URL(request.url);
    target.pathname = legacy.pathname;
    target.search = search;
    const response = NextResponse.redirect(target, 308);
    response.cookies.set(COOKIE_NAMES.locale, legacy.locale, {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      sameSite: "lax",
    });
    return response;
  }

  const correlationId = resolveCorrelationId(request.headers.get(CORRELATION_ID_HEADER));
  const trace = resolveTraceContext(request.headers.get(TRACEPARENT_HEADER));
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce, upgradesInsecureRequests(request));

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CORRELATION_ID_HEADER, correlationId);
  requestHeaders.set(TRACEPARENT_HEADER, formatTraceparent(trace));
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(PATH_HEADER, `${pathname}${search}`);
  requestHeaders.set("content-security-policy", csp);

  const response = handleI18n(new NextRequest(request, { headers: requestHeaders }));
  response.headers.set("content-security-policy", csp);
  response.headers.set(CORRELATION_ID_HEADER, correlationId);
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
