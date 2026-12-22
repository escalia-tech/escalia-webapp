import "server-only";

import { cookies } from "next/headers";

import type { ZodType } from "zod";

import { withTimeout } from "../bff/timeout";
import { getServerEnv } from "../config/env";
import { type BffActionResult, callBffAction, callBffPage } from "./call";

/** Fetches a BFF page for the current request: forwards the session cookie and the page language. */
export async function fetchBffPage<T>(
  operation: string,
  path: `/pages/${string}`,
  schema: ZodType<T>,
  options: { language: string; query?: Record<string, string | undefined>; headers?: Record<string, string> },
): Promise<T> {
  const cookie = (await cookies()).toString();
  const baseUrl = getServerEnv().bffBaseUrl;
  return withTimeout(operation, (signal) =>
    callBffPage({
      baseUrl,
      path,
      query: options.query,
      cookie,
      language: options.language,
      schema,
      signal,
      headers: options.headers,
    }),
  );
}

/** Posts a download action and returns the unmodified binary response for server-side delivery. */
export async function postBffDownloadAction(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  language: string,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const store = await cookies();
  const baseUrl = getServerEnv().bffBaseUrl;
  return withTimeout(operation, async (signal) => {
    if (!baseUrl) throw new Error("The BFF is not configured");
    const response = await fetch(new URL(path, baseUrl), {
      method: "POST",
      headers: {
        accept: "application/pdf, application/problem+json",
        "accept-language": language,
        cookie: store.toString(),
        "content-type": "application/json",
        ...(store.get("XSRF-TOKEN")?.value ? { "x-xsrf-token": store.get("XSRF-TOKEN")?.value } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal,
    });
    if (!response.ok) throw new Error(`The BFF answered ${response.status}`);
    const disposition = response.headers.get("content-disposition") ?? "";
    const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? "conversation.pdf";
    return { bytes: new Uint8Array(await response.arrayBuffer()), filename };
  });
}

/** Sends an action to the BFF for the current request: session cookie, CSRF token and page language. */
export async function postBffAction(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  language: string,
  idempotencyKey?: string,
  timeoutMs?: number,
  headers?: Record<string, string>,
): Promise<BffActionResult> {
  const store = await cookies();
  const baseUrl = getServerEnv().bffBaseUrl;
  return withTimeout(
    operation,
    (signal) =>
      callBffAction({
        baseUrl,
        path,
        body,
        cookie: store.toString(),
        xsrfToken: store.get("XSRF-TOKEN")?.value,
        language,
        idempotencyKey,
        headers,
        signal,
      }),
    timeoutMs,
  );
}
