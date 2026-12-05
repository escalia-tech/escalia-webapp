"use client";

import { Ellipsis } from "lucide-react";
import { useTranslations } from "next-intl";

import { useNavAudience } from "@/components/layout/nav-audience";
import { useSidebar } from "@/components/ui/sidebar";
import { isNavItemActive, MAIN_NAV, navFor } from "@/config/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Destinations kept on the bar; everything else (and Settings) sits behind "More", which opens the full menu. */
export const BOTTOM_NAV_LIMIT = 4;

/**
 * Phone tab bar: the first destinations of the menu at the thumb, plus "More" for the full menu. It regroups the
 * same items as the side menu, so it adds no destination; it only shows on phones (the side menu drawer stays).
 */
export function BottomNav() {
  const t = useTranslations("shell.nav");
  const pathname = usePathname();
  const audience = useNavAudience();
  const { openMobile, setOpenMobile } = useSidebar();
  const items = navFor(MAIN_NAV, audience).slice(0, BOTTOM_NAV_LIMIT);

  return (
    <nav
      aria-label={t("bottomLabel")}
      data-bottom-nav
      className="bg-background/95 supports-[backdrop-filter]:bg-background/80 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="flex h-14">
        {items.map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.key} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 px-1 text-xs leading-tight font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                <span className="max-w-full truncate">{t(`short.${item.key}`)}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setOpenMobile(true)}
            aria-haspopup="dialog"
            aria-expanded={openMobile}
            className="text-muted-foreground flex h-full w-full flex-col items-center justify-center gap-0.5 px-1 text-xs leading-tight font-medium"
          >
            <Ellipsis className="size-5" aria-hidden />
            <span>{t("more")}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
