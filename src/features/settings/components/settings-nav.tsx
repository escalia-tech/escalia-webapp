"use client";

import { useEffect, useRef, useState } from "react";

import { useTranslations } from "next-intl";

import { useNavAudience } from "@/components/layout/nav-audience";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const SECTIONS = ["profile", "organization", "preferences", "security", "privacy", "notifications"] as const;

/**
 * Section links of the Settings area. Horizontal and scrollable on narrow screens, vertical on desktop. On a phone
 * the current section is scrolled into view and the right edge fades while more sections wait off-screen, so the
 * last ones (Privacy, Notifications) are not mistaken for missing.
 */
export function SettingsNav({ hasCore }: { hasCore: boolean }) {
  const t = useTranslations("settings.nav");
  const { landlord } = useNavAudience();
  // "Organisation" exists only for a landlord, and only when the platform core is connected (it 404s otherwise).
  const sections = SECTIONS.filter((section) => section !== "organization" || (landlord && hasCore));
  const pathname = usePathname();
  const scroller = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.querySelector("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
    const update = () => setMore(node.scrollLeft + node.clientWidth < node.scrollWidth - 4);
    update();
    node.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      node.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <nav
      ref={scroller}
      aria-label={t("label")}
      data-more={more}
      className="-mx-1 overflow-x-auto px-1 data-[more=true]:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] lg:mx-0 lg:w-56 lg:shrink-0 lg:overflow-visible lg:px-0 lg:data-[more=true]:[mask-image:none]"
    >
      <ul className="flex gap-1 lg:flex-col">
        {sections.map((section) => {
          const active = pathname === `/settings/${section}`;
          return (
            <li key={section} className="shrink-0">
              <Link
                href={`/settings/${section}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "hover:bg-muted flex h-(--button-height) items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(section)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
