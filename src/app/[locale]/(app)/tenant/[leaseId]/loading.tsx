import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** Tenant lease placeholder: the lease summary, the balance and the message thread. */
export default function TenantLeaseLoading() {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-5">
      <span className="sr-only">{t("loading")}</span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-16" />
      <Skeleton className="h-72 max-w-3xl" />
    </div>
  );
}
