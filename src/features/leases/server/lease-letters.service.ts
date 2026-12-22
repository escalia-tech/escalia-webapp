import "server-only";

import { cookies } from "next/headers";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";
import { getServerEnv } from "@/server/config/env";

import { type LetterList, type LetterOutcome, letterListSchema, parseDraft } from "../schemas/lease-letters.schema";

/** The refusals the page can tell apart: not found, and a refused draft. */
const PASSED = new Set([404, 422]);
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The letters are a panel of the lease: when they cannot be read the rest of the page still shows (null). */
export async function fetchLeaseLetters(leaseId: string, language: string): Promise<LetterList | null> {
  try {
    return await fetchBffPage(
      "lease.letters",
      `/pages/leases/${encodeURIComponent(leaseId)}/letters`,
      letterListSchema,
      { language },
    );
  } catch {
    return null;
  }
}

/** "Envoyer": the letter is made from the template, kept in the vault and told to each recipient (FR-DOC-03 BR-8). */
export async function sendLetter(leaseId: string, form: FormData, language: string): Promise<LetterOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseDraft(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction("lease.letter.send", `/actions/send-letter/${leaseId}`, parsed.body, language);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** FR-TEN-03 AC-2: warn when free-letter wording makes post-dated cheques sound compulsory. */
export async function checkPostdatedChequeText(text: string, language: string): Promise<boolean> {
  if (!text.trim()) return false;
  try {
    const result = await postBffAction(
      "lease.letter.check-postdated-cheques",
      "/actions/check-postdated-cheque-text",
      { text },
      language,
    );
    if (!result.ok || typeof result.body !== "object" || result.body === null) return false;
    const findings = (result.body as { findings?: unknown }).findings;
    return (
      Array.isArray(findings) &&
      findings.some((finding) => {
        if (typeof finding !== "object" || finding === null) return false;
        return (finding as { outcome?: unknown }).outcome === "WARN";
      })
    );
  } catch {
    return false;
  }
}

/** The watermarked preview of a draft, as the BFF makes it; read for this request only and never cached. */
export async function previewLetter(
  leaseId: string | null,
  form: FormData,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  if (leaseId === null || !ID.test(leaseId) || !baseUrl) return new Response(null, { status: 404 });
  const parsed = parseDraft(form);
  if (!parsed.ok) return new Response(null, { status: 400 });
  const store = await cookies();
  const headers: Record<string, string> = {
    accept: "application/pdf",
    "content-type": "application/json",
    cookie: store.toString(),
  };
  const xsrf = store.get("XSRF-TOKEN")?.value;
  if (xsrf) headers["x-xsrf-token"] = xsrf;
  const upstream = await fetcher(new URL(`/actions/preview-letter/${leaseId}`, baseUrl), {
    method: "POST",
    headers,
    body: JSON.stringify(parsed.body),
    cache: "no-store",
  });
  if (!upstream.ok) return new Response(null, { status: PASSED.has(upstream.status) ? upstream.status : 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "cache-control": "no-store",
      "content-disposition": 'inline; filename="letter-draft.pdf"',
      "x-content-type-options": "nosniff",
    },
  });
}
