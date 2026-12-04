import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { VisitManager } from "@/features/showings/components/visit-manager";
import { isId, isToken } from "@/features/showings/schemas/showings.schema";

type PageProps = {
  params: Promise<{ slug: string; bookingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The link of the confirmation email: add the visit to a calendar or cancel it. The token is the only credential. */
export default async function Page({ params, searchParams }: PageProps) {
  const [{ bookingId }, query, t] = await Promise.all([params, searchParams, getTranslations("showings.visit")]);
  const token = Array.isArray(query.token) ? query.token[0] : query.token;
  if (!isId(bookingId) || !token || !isToken(token)) notFound();
  return (
    <article className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </header>
      <VisitManager bookingId={bookingId} token={token} />
    </article>
  );
}
