import { z } from "zod";

import type { AuthenticatorAppSetup, AuthenticatorAppStatus } from "@/features/auth/account-outcomes";
import { ApplicationError } from "@/lib/observability/errors/application-error";

import type { BffCall } from "./account-sign-in-core";

/**
 * The authenticator app (decision on the second factor: the email code is the default, the app is strongly
 * recommended, never required). The BFF asks Tisseria; this module relays the browser's BFF cookies and CSRF token
 * and checks the answers. Pure (the fetcher is injected) so it is tested without a server. Keys and codes are never
 * logged.
 */

const statusSchema = z.object({ inUse: z.boolean(), recommended: z.boolean() });

const setupSchema = z.object({
  secretCode: z.string().regex(/^[A-Z2-7]+=*$/),
  otpauthUri: z.string().startsWith("otpauth://totp/"),
  // Shown in an img only: a data URI of an SVG drawn by the BFF, never markup put in the page.
  qrCode: z.string().startsWith("data:image/svg+xml;base64,"),
});

export type ConfirmOutcome = "added" | "codeInvalid";

async function send(call: BffCall, method: "GET" | "POST", path: string, body?: unknown) {
  const cookies = call.cookies ?? [];
  const xsrf = cookies.find((cookie) => cookie.name === "XSRF-TOKEN")?.value;
  const headers: Record<string, string> = {
    accept: "application/json",
    cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
  };
  if (method === "POST" && xsrf) headers["x-xsrf-token"] = xsrf;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await (call.fetcher ?? fetch)(new URL(path, call.baseUrl), {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: call.signal,
  });
  if (response.status === 401) throw new ApplicationError("auth.unauthenticated", "Authentication is required");
  return response;
}

function unavailable(status: number): ApplicationError {
  return new ApplicationError("auth.provider_unavailable", `The BFF authenticator app answered ${status}`, {
    retryable: true,
  });
}

async function parsed<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  if (!response.ok) throw unavailable(response.status);
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw unavailable(response.status);
  return result.data;
}

/** Whether the person uses an authenticator app, and whether Escalia recommends one to them. */
export async function readAuthenticatorApp(call: BffCall): Promise<AuthenticatorAppStatus> {
  return parsed(await send(call, "GET", "/auth/authenticator-app"), statusSchema);
}

/** Starts adding the app: the key, its link and the QR code. */
export async function startAuthenticatorApp(call: BffCall): Promise<AuthenticatorAppSetup> {
  return parsed(await send(call, "POST", "/auth/authenticator-app/setup"), setupSchema);
}

/** Turns the app on with the first code it shows. */
export async function confirmAuthenticatorApp(call: BffCall, code: string): Promise<ConfirmOutcome> {
  const response = await send(call, "POST", "/auth/authenticator-app/confirm", { code });
  if (response.status === 204) return "added";
  if (response.status === 400) return "codeInvalid";
  throw unavailable(response.status);
}
