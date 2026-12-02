import "server-only";

import { cookies } from "next/headers";

import { z } from "zod";

import { ID, parsePayment, paymentBodySchema } from "../schemas/ledger.schema";
import type { LedgerInvalid } from "./ledger.service";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto";

const attemptSchema = z.object({ key: z.uuid(), body: paymentBodySchema });
const TOKEN_VERSION = "v1";

async function sessionKey() {
  const session = (await cookies()).get("ESCALIA_SESSION")?.value;
  return session ? Buffer.from(hkdfSync("sha256", session, "", "escalia.ledger.payment-attempt.v1", 32)) : undefined;
}

export async function preparePaymentAttempt(
  leaseId: string,
  form: FormData,
): Promise<{ status: "prepared"; token: string } | LedgerInvalid | { status: "session" }> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const payment = parsePayment(form);
  if (!payment.ok) return { status: "invalid", reason: payment.reason };
  const key = await sessionKey();
  if (!key) return { status: "session" };

  // Store only an opaque, authenticated envelope in the tab. It binds the original normalized payment to
  // this lease and login session, including a charge that might disappear from the form after a commit.
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce).setAAD(Buffer.from(leaseId));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify({ key: randomUUID(), body: payment.body })),
    cipher.final(),
  ]);
  return {
    status: "prepared",
    token: [
      TOKEN_VERSION,
      nonce.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      ciphertext.toString("base64url"),
    ].join("."),
  };
}

export async function openPaymentAttempt(
  leaseId: string,
  token: string,
): Promise<z.infer<typeof attemptSchema> | undefined> {
  if (!ID.test(leaseId) || typeof token !== "string" || token.length > 2000) return undefined;
  const [version, nonce, tag, data, extra] = token.split(".");
  if (version !== TOKEN_VERSION || !nonce || !tag || !data || extra !== undefined) return undefined;
  const key = await sessionKey();
  if (!key) return undefined;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(nonce, "base64url"), { authTagLength: 16 })
      .setAAD(Buffer.from(leaseId))
      .setAuthTag(Buffer.from(tag, "base64url"));
    const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]);
    const parsed = attemptSchema.safeParse(JSON.parse(plain.toString("utf8")));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
