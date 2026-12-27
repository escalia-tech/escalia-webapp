import { type ReactNode, Suspense } from "react";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

/** UX B1: the placeholder of one section while it streams in; the rest of the page is already usable. */
export function SectionSkeleton({ rows = 2 }: { rows?: number }) {
  const t = useTranslations("common.a11y");
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-3 rounded-xl border p-5">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-5 w-48 max-w-full" />
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={`row-${row}`} className="h-12" />
      ))}
    </div>
  );
}

async function Awaited<T>({ load, render }: { load: Promise<T>; render: (value: T) => ReactNode }) {
  return render(await load);
}

/**
 * UX B1: one section of a page, shown as soon as its own data is in. The section's load is started by the page with
 * the others (no waterfall); each failure is already settled into its own "could not load" block by `settle`.
 */
export function StreamedSection<T>({
  load,
  rows,
  children,
}: {
  load: Promise<T>;
  rows?: number;
  children: (value: T) => ReactNode;
}) {
  return (
    <Suspense fallback={<SectionSkeleton rows={rows} />}>
      <Awaited load={load} render={children} />
    </Suspense>
  );
}

/** UX B1: a section that loads its own data (an async server component), streamed in behind a placeholder. */
export function Streamed({ rows, children }: { rows?: number; children: ReactNode }) {
  return <Suspense fallback={<SectionSkeleton rows={rows} />}>{children}</Suspense>;
}
