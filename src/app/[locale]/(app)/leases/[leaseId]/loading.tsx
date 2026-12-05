import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Lease page placeholder: the summary card, the sections bar and the first headed sections. */
export default function LeaseLoading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-5">
      <span className="sr-only">{t("loading")}</span>
      <div className="bg-card grid gap-4 rounded-xl border p-4 sm:p-5">
        <div className="grid gap-2">
          <Skeleton className="h-5 w-64 max-w-full" />
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {["one", "two", "three", "four", "five"].map((tab) => (
          <Skeleton key={tab} className="h-9 w-24 shrink-0" />
        ))}
      </div>
      <Skeleton className="h-48" />
      <Skeleton className="h-64" />
    </div>
  );
}
