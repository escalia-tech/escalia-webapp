import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const isProduction = process.env.NODE_ENV === "production";

/**
 * Static security headers. The Content-Security-Policy (nonce based) is generated per request
 * in `src/proxy.ts`, because a nonce cannot be produced at build time.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  // The import service accepts 2,000,000 bytes. The transport also needs room for multipart framing.
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  // Self-hosted Docker/Kubernetes; Vercel deployments ignore this output mode.
  output: "standalone",
  // Next.js must not rewrite AGENTS.md / CLAUDE.md (project-owned agent instructions).
  agentRules: false,
  poweredByHeader: false,
  // The section was renamed from "properties" to "buildings" (domain vocabulary, escalia-specs page-model).
  async redirects() {
    return [
      { source: "/properties", destination: "/buildings", permanent: true },
      { source: "/properties/:id", destination: "/buildings/:id", permanent: true },
      // FR-TEN-06 BR-9: the guide lives at /droits; /rights is the English alias.
      { source: "/rights", destination: "/droits", permanent: true },
      { source: "/rights/:id", destination: "/droits/:id", permanent: true },
      // No units or tenants list in Phase 1 (page model): the old addresses go to the buildings and the leases. Done
      // here, before rendering, so the browser gets one 307 instead of a page that navigates again once loaded.
      { source: "/units", destination: "/buildings", permanent: false },
      { source: "/tenants", destination: "/leases", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The signer reads the PDF in a frame of the signing page (FR-DOC-02 BR-4): only this page may frame it. Listed
      // last, so it overrides the DENY above for this one path.
      {
        source: "/api/bff/signing/document",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
