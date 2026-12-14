"use client";

import { useCallback, useEffect } from "react";

import { useTranslations } from "next-intl";

import { expandLeaseSectionTarget, LEASE_SECTIONS } from "../schemas/lease-sections";

/** A sticky section index that expands collapsed sections before following an anchor. */
export function LeaseSectionsBar() {
  const t = useTranslations("leases");
  const revealHashTarget = useCallback(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const target = document.getElementById(id);
    expandLeaseSectionTarget(target);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "start",
        });
      });
    }
  }, []);

  useEffect(() => {
    revealHashTarget();
    window.addEventListener("hashchange", revealHashTarget);
    window.addEventListener("popstate", revealHashTarget);
    return () => {
      window.removeEventListener("hashchange", revealHashTarget);
      window.removeEventListener("popstate", revealHashTarget);
    };
  }, [revealHashTarget]);

  return (
    <nav
      aria-label={t("sections.label")}
      className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-(--header-height) z-20 -mx-1 overflow-x-auto border-b px-1 backdrop-blur"
    >
      <ul className="flex w-max gap-1 py-1">
        {LEASE_SECTIONS.map((section) => (
          <li key={section}>
            <a
              href={`#${section}`}
              onClick={() => expandLeaseSectionTarget(document.getElementById(section))}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex h-9 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 pointer-coarse:h-11"
            >
              {t(`sections.${section}`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
