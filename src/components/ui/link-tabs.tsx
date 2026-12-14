"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export interface LinkTab {
  key: string;
  href: `/${string}`;
  label: string;
}

export function tabOverflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return {
    left: scrollLeft > 1,
    right: scrollLeft + clientWidth < scrollWidth - 1,
  };
}

export function tabScrollTarget(
  container: { left: number; width: number; scrollLeft: number },
  tab: { left: number; width: number },
): number | undefined {
  const containerRight = container.left + container.width;
  const tabRight = tab.left + tab.width;
  if (tab.left < container.left) return container.scrollLeft + tab.left - container.left;
  if (tabRight > containerRight) return container.scrollLeft + tabRight - containerRight;
  return undefined;
}

/**
 * The one look for views that live in the URL (UX audit PR-9): a scrollable row of links, the current one marked with
 * `aria-current="page"`, 44 px tall on touch screens, a 3:1 boundary and the token focus ring.
 */
export function LinkTabs({ label, tabs, current }: { label: string; tabs: LinkTab[]; current: string }) {
  const scroller = useRef<HTMLElement>(null);
  const activeTab = useRef<HTMLAnchorElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const element = scroller.current;
    if (element) setEdges(tabOverflowEdges(element.scrollLeft, element.clientWidth, element.scrollWidth));
  }, []);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    updateEdges();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(updateEdges);
    observer?.observe(element);
    window.addEventListener("resize", updateEdges);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateEdges);
    };
  }, [updateEdges, tabs]);

  useEffect(() => {
    const container = scroller.current;
    const tab = activeTab.current;
    if (!container || !tab) return;
    const target = tabScrollTarget(
      { left: container.getBoundingClientRect().left, width: container.clientWidth, scrollLeft: container.scrollLeft },
      { left: tab.getBoundingClientRect().left, width: tab.getBoundingClientRect().width },
    );
    if (target === undefined) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ left: target, behavior: reducedMotion ? "auto" : "smooth" });
  }, [current]);

  return (
    <div className="relative -mx-1 mb-4">
      <nav
        ref={scroller}
        aria-label={label}
        tabIndex={edges.left || edges.right ? 0 : undefined}
        onScroll={updateEdges}
        className="overflow-x-auto px-1 pb-1 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-2"
      >
        <ul className="flex w-max gap-1 border-b border-border">
          {tabs.map((tab) => {
            const active = tab.key === current;
            return (
              <li key={tab.key}>
                <Link
                  ref={active ? activeTab : undefined}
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
      {edges.left ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-background to-transparent"
        />
      ) : null}
      {edges.right ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-background to-transparent"
        />
      ) : null}
    </div>
  );
}
