import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { type InboxPageFilters, inboxPageHref } from "../lib/inbox-page-url";

export function InboxPagination({
  tenant,
  page,
  pageSize,
  totalCount,
  filters,
  labels,
}: {
  tenant: boolean;
  page: number;
  pageSize: number;
  totalCount: number;
  filters: InboxPageFilters;
  labels: { previous: string; next: string; pageOf: string };
}) {
  const pageCount = Math.ceil(totalCount / pageSize);
  if (pageCount <= 1) return null;

  return (
    <nav aria-label={labels.pageOf} className="flex items-center justify-between gap-3 pt-4">
      {page <= 1 ? (
        <Button disabled variant="outline">
          {labels.previous}
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link href={inboxPageHref(tenant, page - 1, filters)}>{labels.previous}</Link>
        </Button>
      )}
      <span aria-live="polite" className="text-muted-foreground text-sm tabular-nums">
        {labels.pageOf.replace("{page}", String(page)).replace("{pages}", String(pageCount))}
      </span>
      {page >= pageCount ? (
        <Button disabled variant="outline">
          {labels.next}
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link href={inboxPageHref(tenant, page + 1, filters)}>{labels.next}</Link>
        </Button>
      )}
    </nav>
  );
}
