import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Building page placeholder: the building header, its tabs and the units list. */
export default function BuildingLoading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-5">
      <span className="sr-only">{t("loading")}</span>
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {["one", "two", "three", "four", "five", "six", "seven"].map((tab) => (
          <Skeleton key={tab} className="h-9 w-28 shrink-0" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {["first", "second", "third", "fourth", "fifth", "sixth"].map((unit) => (
          <Skeleton key={unit} className="h-28" />
        ))}
      </div>
    </div>
  );
}
