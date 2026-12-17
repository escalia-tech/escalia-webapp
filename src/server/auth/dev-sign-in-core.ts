import { ApplicationError } from "@/lib/observability/errors/application-error";

/**
 * Local sign-in for a developer, without DevTools: signs a fixture user in at the BFF dev mode
 * (`POST /auth/dev/login`, escalia.auth.mode=dev) and, for a landlord, creates the organization so the
 * first screen is usable. Pure (the fetcher is injected) so it is tested without a server.
 */

export const DEV_USERS = ["landlord-1", "coowner-1", "tenant-1", "applicant-1"] as const;
export type DevUser = (typeof DEV_USERS)[number];

/**
 * Who the demo entry signs in as: the owner of the fictional demo organization that escalia-e2e seeds on the
 * stack (`stack/seed-demo.sh`). The demo shows that organization on the real BFF and core (UX audit C4).
 */
export const DEMO_USER: DevUser = "landlord-1";

export interface BffCookie {
  name: string;
  value: string;
}

export function parseSetCookies(values: readonly string[]): BffCookie[] {
  return values.flatMap((line) => {
    const end = line.indexOf(";");
    const pair = end === -1 ? line : line.slice(0, end);
    const at = pair.indexOf("=");
    return at > 0 ? [{ name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim() }] : [];
  });
}

export async function signInDevUser(options: {
  baseUrl: string;
  user: DevUser;
  signal: AbortSignal;
  fetcher?: typeof fetch;
  ensureOrganization?: boolean;
  requireExistingBuilding?: boolean;
}): Promise<BffCookie[]> {
  const fetcher = options.fetcher ?? fetch;
  const login = await fetcher(new URL("/auth/dev/login", options.baseUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ user: options.user }),
    cache: "no-store",
    signal: options.signal,
  });
  if (!login.ok) {
    throw new ApplicationError("upstream.unavailable", `The BFF dev sign-in answered ${login.status}`, {
      retryable: false,
    });
  }
  const cookies = parseSetCookies(login.headers.getSetCookie());
  const xsrf = cookies.find((cookie) => cookie.name === "XSRF-TOKEN")?.value;
  if (options.requireExistingBuilding) {
    const portfolio = await fetcher(new URL("/pages/buildings?page=1&pageSize=1", options.baseUrl), {
      method: "GET",
      headers: { cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
      cache: "no-store",
      signal: options.signal,
    });
    if (!portfolio.ok) {
      throw new ApplicationError("upstream.unavailable", `The demo portfolio answered ${portfolio.status}`, {
        retryable: false,
      });
    }
    const page: unknown = await portfolio.json();
    const items = typeof page === "object" && page !== null && "items" in page ? page.items : undefined;
    if (!Array.isArray(items) || items.length === 0) {
      throw new ApplicationError("organization.missing", "The seeded demo organization is not available");
    }
  }
  if (options.ensureOrganization !== false && options.user === "landlord-1" && xsrf) {
    // 201 created, 409 already there: both leave the landlord with an organization.
    await fetcher(new URL("/actions/create-organization", options.baseUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-xsrf-token": xsrf,
        cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
      },
      body: "{}",
      cache: "no-store",
      signal: options.signal,
    });
  }
  return cookies;
}

/** Local only: the BFF is configured, demo mode is on and the environment is a developer's own. */
export function devSignInAvailable(env: {
  bffBaseUrl: string | undefined;
  demoModeEnabled: boolean;
  appEnv: string;
}): boolean {
  return Boolean(env.bffBaseUrl) && env.demoModeEnabled && ["local", "development", "test"].includes(env.appEnv);
}

/** The demo entry needs demo mode and a BFF to sign in to: there is no demo data in the webapp any more. */
export function demoEntryAvailable(env: { bffBaseUrl: string | undefined; demoModeEnabled: boolean }): boolean {
  return Boolean(env.bffBaseUrl) && env.demoModeEnabled;
}
