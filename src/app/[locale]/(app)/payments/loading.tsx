import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Payments placeholder: the summary figures above the table of entries. */
export default function PaymentsLoading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-5">
      <span className="sr-only">{t("loading")}</span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-10 w-72 max-w-full" />
      <div className="grid gap-2">
        {["first", "second", "third", "fourth", "fifth"].map((row) => (
          <Skeleton key={row} className="h-12" />
        ))}
      </div>
    </div>
  );
}
