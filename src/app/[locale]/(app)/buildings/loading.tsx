import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Buildings list placeholder: title, search controls, result count and table rows. */
export default function BuildingsLoading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-5">
      <span className="sr-only">{t("loading")}</span>
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="bg-card grid gap-4 rounded-xl border p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-9 w-24" />
          </div>
          <Skeleton className="h-10 w-36" />
        </div>
        <Skeleton className="h-4 w-28" />
        <div className="grid gap-3">
          {["first", "second", "third", "fourth", "fifth"].map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
