import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/layout/page-header";
import { MessagesPanel } from "@/features/leases/components/messages-panel";
import { fetchThreadConversation } from "@/features/leases/server/messages.service";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases.messages");
  return { title: t("title") };
}

export default async function TenantThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const [{ threadId }, locale, t] = await Promise.all([params, getLocale(), getTranslations("leases.messages")]);
  let thread = null;
  try {
    thread = await fetchThreadConversation(threadId, locale, true);
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/tenant/messages/threads/${threadId}`);
  }
  return (
    <>
      <PageHeader title={t("title")} />
      <MessagesPanel leaseId={threadId} thread={thread} tenant threadId />
    </>
  );
}
