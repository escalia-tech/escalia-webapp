import type { DocumentFormState } from "../server/documents.actions";
import type { DirectOpen, DirectState } from "../server/documents.service";

/** What the upload form shows: the vault's answers, plus a file Media is still checking when the form stops waiting. */
export type UploadState = DocumentFormState | { status: "late" };

/** The steps of a direct upload, given so the form and its tests can each supply their own. */
export type DirectSteps = {
  /** Opens the upload with the file's SHA-256, which Media's storage holds the bytes to. */
  open: (sha256: string) => Promise<DirectOpen>;
  confirm: (uploadId: string) => Promise<DirectState>;
  state: (uploadId: string) => Promise<DirectState>;
  put: (url: string, init: RequestInit) => Promise<Response>;
  wait: (ms: number) => Promise<void>;
  checking: () => void;
};

/** How often, and how long, the form asks whether Media has checked the file. */
export const POLL_MS = 1500;
export const POLL_TIMES = 40;

/**
 * M2: sends the file straight to Tisseria Media. "fallback" means the vault takes files itself: the usual form sends
 * the file instead. Escalia's checks come first (open), Media's after the file arrives (confirm, then state).
 */
export async function sendDirect(file: File, steps: DirectSteps): Promise<UploadState | "fallback"> {
  const sha256 = await sha256Hex(file);
  // Without the browser's digest (a page served without HTTPS), the usual form sends the file instead.
  if (sha256 === undefined) return "fallback";
  const opened = await steps.open(sha256);
  if (opened.status === "unavailable") return "fallback";
  if (opened.status !== "opened") return opened;
  const sent = await steps
    .put(opened.url, { method: "PUT", headers: opened.headers, body: file })
    .catch(() => undefined);
  if (!sent?.ok) return { status: "refused", message: undefined };
  steps.checking();
  let current = await steps.confirm(opened.uploadId);
  for (let asked = 0; current.status === "checking" && asked < POLL_TIMES; asked++) {
    await steps.wait(POLL_MS);
    current = await steps.state(opened.uploadId);
  }
  return current.status === "checking" ? { status: "late" } : current;
}

/** The file's SHA-256 in hex, or none where the browser offers no digest. */
export async function sha256Hex(file: Blob): Promise<string | undefined> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle === undefined) return undefined;
  const digest = await subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
