import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";

import { type LeaseSection, leaseNextAction, leaseTenants } from "../schemas/lease-sections";
import type { Lease } from "../schemas/leases.schema";

/**
 * The lease at a glance (UX audit PR-6): where, who, how long, how much, what is owed, and the one next step its
 * status calls for. Everything else is further down, in headed sections.
 */
export async function LeaseSummary({
  lease,
  place,
  balanceCents,
  locale,
}: {
  lease: Lease;
  place: string | undefined;
  balanceCents: number | undefined;
  locale: string;
}) {
  const [t, format] = await Promise.all([getTranslations("leases"), getFormatter()]);
  const next = leaseNextAction(lease.status);
  const tenants = leaseTenants(lease);
  const day = (iso: string) => format.dateTime(new Date(`${iso}T12:00:00`), { dateStyle: "medium" });
  const terms = lease.terms;
  let term = t("glance.none");
  if (terms?.endDate) term = t("glance.term", { start: day(terms.startDate), end: day(terms.endDate) });
  else if (terms) term = t("glance.termOpen", { start: day(terms.startDate) });
  return (
    <section aria-label={t("glance.label")} className="bg-card grid gap-4 rounded-xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <p className="text-lg font-semibold">{place ?? t("one.title")}</p>
          <p className="text-muted-foreground text-sm">{tenants.length > 0 ? tenants.join(", ") : t("noTenant")}</p>
        </div>
        <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">{t("glance.termLabel")}</dt>
          <dd className="font-medium">{term}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("glance.rent")}</dt>
          <dd className="font-medium tabular-nums">
            {terms ? formatMoney(terms.rentCents, locale) : t("glance.none")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("glance.balance")}</dt>
          <dd className="font-medium tabular-nums">
            {balanceCents === undefined ? t("glance.none") : formatMoney(balanceCents, locale)}
          </dd>
        </div>
      </dl>
      {next ? (
        <div>
          <a href={`#${next.section}`} className={buttonVariants()}>
            {t(`glance.next.${next.key}`)}
          </a>
        </div>
      ) : null}
    </section>
  );
}

/** One headed section of the lease page; `scroll-mt` keeps its heading clear of the sticky bars. */
export async function LeaseSectionBlock({
  id,
  open = true,
  children,
}: {
  id: LeaseSection;
  open?: boolean;
  children: React.ReactNode;
}) {
  const t = await getTranslations("leases");
  if (!open) {
    return (
      <details id={id} className="scroll-mt-32 rounded-xl border">
        <summary className="cursor-pointer px-4 py-3">
          <h2
            id={`${id}-heading`}
            className="text-muted-foreground inline text-sm font-semibold tracking-wide uppercase"
          >
            {t(`sections.${id}`)}
          </h2>
          <span className="text-muted-foreground ml-2 text-xs">{t("sections.showMore")}</span>
        </summary>
        <div className="grid gap-6 border-t p-4">{children}</div>
      </details>
    );
  }
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="grid scroll-mt-32 gap-6">
      <h2
        id={`${id}-heading`}
        className="text-muted-foreground border-b pb-2 text-sm font-semibold tracking-wide uppercase"
      >
        {t(`sections.${id}`)}
      </h2>
      {children}
    </section>
  );
}
