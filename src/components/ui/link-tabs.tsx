import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export interface LinkTab {
  key: string;
  href: `/${string}`;
  label: string;
}

/**
 * The one look for views that live in the URL (UX audit PR-9): a scrollable row of links, the current one marked with
 * `aria-current="page"`, 44 px tall on touch screens, a 3:1 boundary and the token focus ring.
 */
export function LinkTabs({ label, tabs, current }: { label: string; tabs: LinkTab[]; current: string }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-4 overflow-x-auto px-1 pb-1">
      <ul className="flex w-max gap-1 border-b border-border">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring -mb-px inline-flex h-9 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 pointer-coarse:h-11",
                  active
                    ? "border-primary text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent hover:border-input",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
