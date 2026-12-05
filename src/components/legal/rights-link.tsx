"use client";

import { BookOpenIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

/**
 * FR-TEN-06 BR-6: "Comprendre mes droits", on a screen that asks the tenant to decide. It opens the guide's article
 * on the topic, or the guide itself.
 */
export function RightsLink({ article, className }: { article?: string; className?: string }) {
  const t = useTranslations("rights");
  return (
    <Link
      href={(article ? `/droits/${article}` : "/droits") as `/${string}`}
      className={`focus-visible:ring-ring inline-flex min-h-8 items-center gap-1.5 rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:ring-2 ${className ?? ""}`}
    >
      <BookOpenIcon aria-hidden className="size-4" />
      {t("understand")}
    </Link>
  );
}
