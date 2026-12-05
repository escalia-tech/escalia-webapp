import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Loading UI for this public flow (UX audit PR-14): a document-shaped skeleton, announced politely. */
export default function Loading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="mx-auto grid w-full max-w-3xl gap-4">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-8 w-72 max-w-full" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-96" />
      <Skeleton className="h-11 w-40" />
    </div>
  );
}
