import type { ReactNode } from "react";

import { Link } from "@/i18n/navigation";

export interface MobileDataCard {
  key: string;
  title: string;
  href?: `/${string}`;
  openLabel?: string;
  fields: Array<{ label: string; value: ReactNode }>;
}

/** Compact phone layout for a data table; the comparable table remains available at the desktop breakpoint. */
export function MobileDataCards({ label, items }: { label: string; items: MobileDataCard[] }) {
  return (
    <ul aria-label={label} className="grid gap-3 sm:hidden">
      {items.map((item) => (
        <li key={item.key}>
          <article className="rounded-lg border p-3">
            <h3 className="font-medium">
              {item.href ? (
                <Link
                  href={item.href}
                  aria-label={item.openLabel}
                  className="focus-visible:ring-ring inline-flex min-h-11 items-center underline underline-offset-4 outline-none focus-visible:ring-2"
                >
                  {item.title}
                </Link>
              ) : (
                item.title
              )}
            </h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {item.fields.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="text-muted-foreground">{field.label}</dt>
                  <dd className="font-medium break-words tabular-nums">{field.value}</dd>
                </div>
              ))}
            </dl>
          </article>
        </li>
      ))}
    </ul>
  );
}
