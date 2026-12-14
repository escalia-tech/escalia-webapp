"use client";

import { useEffect, useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { Building2, DoorOpen, FileText, Search, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { useNavAudience } from "@/components/layout/nav-audience";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ALL_NAV, navFor } from "@/config/navigation";
import type { BuildingSearchResults } from "@/features/portfolio/lib/building-search";
import { useRouter } from "@/i18n/navigation";
import { bffFetch } from "@/lib/bff-client";

import { hasSearchFailure, retrySearch } from "./search-command-state";

type SearchKind = "LEASE" | "UNIT" | "TENANT";
type SearchHit = { kind: SearchKind; id: string; label: string; context: string };

const GROUPS = [
  { kind: "LEASE", label: "groupLeases", icon: FileText },
  { kind: "UNIT", label: "groupUnits", icon: DoorOpen },
  { kind: "TENANT", label: "groupTenants", icon: UserRound },
] as const;

function matches(text: string, query: string) {
  const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return fold(text).includes(fold(query));
}

function useDebounced(value: string, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Global search combines local navigation and results from the organization's BFF-backed portfolio. */
export function SearchCommand() {
  const audience = useNavAudience();
  const t = useTranslations("shell");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 250);
  // UX audit PR-13: Windows and Linux use Ctrl, not ⌘.
  const [shortcut, setShortcut] = useState("⌘K");
  useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.userAgent)) setShortcut("Ctrl K");
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const buildings = useQuery({
    queryKey: ["buildings", "search", debounced],
    queryFn: ({ signal }) =>
      bffFetch<BuildingSearchResults>(`/api/bff/buildings?q=${encodeURIComponent(debounced)}`, { signal }),
    enabled: open && audience.landlord && debounced.length >= 2,
  });
  const buildingHits = buildings.data?.items ?? [];

  const matchesQuery = open && audience.landlord && debounced.length >= 1 && query.trim() === debounced;
  const portfolio = useQuery({
    queryKey: ["command-portfolio", debounced],
    queryFn: ({ signal }) =>
      bffFetch<{ items: SearchHit[]; partial: boolean }>(`/api/bff/search?q=${encodeURIComponent(debounced)}`, {
        signal,
      }),
    enabled: matchesQuery,
    gcTime: 0,
    retry: false,
  });
  const results = matchesQuery ? (portfolio.data?.items ?? []) : [];
  const navigation = navFor(ALL_NAV, audience).filter((item) => matches(t(`nav.items.${item.key}`), query.trim()));
  const searchUnavailable = hasSearchFailure(
    Boolean(portfolio.isError),
    Boolean(portfolio.data?.partial),
    buildings.isError,
  );

  function retry() {
    void retrySearch(
      () => portfolio.refetch(),
      () => buildings.refetch(),
    );
  }

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Control+K Meta+K"
        className="text-muted-foreground h-(--control-height) w-9 justify-center px-0 font-normal md:w-full md:max-w-sm md:justify-start md:gap-2 md:px-3"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="sr-only truncate md:not-sr-only">{t("header.search.trigger")}</span>
        <kbd
          aria-hidden
          className="bg-muted text-muted-foreground pointer-events-none ml-auto hidden rounded border px-1.5 font-sans text-[11px] font-medium md:inline"
        >
          {shortcut}
        </kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t("header.search.title")}
        description={t("header.search.description")}
      >
        <Command shouldFilter={false}>
          <CommandInput
            maxLength={100}
            value={query}
            onValueChange={setQuery}
            placeholder={t("header.search.placeholder")}
          />
          <CommandList>
            <CommandEmpty>
              {portfolio.isFetching || buildings.isFetching ? t("header.search.loading") : t("header.search.empty")}
            </CommandEmpty>
            {searchUnavailable ? (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-sm">
                <span>{t("header.search.unavailable")}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={retry}
                  disabled={portfolio.isFetching || buildings.isFetching}
                >
                  {portfolio.isFetching || buildings.isFetching
                    ? t("header.search.retrying")
                    : t("header.search.retry")}
                </Button>
              </div>
            ) : null}
            <CommandGroup heading={t("header.search.groupPages")}>
              {navigation.map((item) => {
                const Icon = item.icon;
                const label = t(`nav.items.${item.key}`);
                return (
                  <CommandItem key={item.key} value={label} onSelect={() => go(item.href)}>
                    <Icon aria-hidden />
                    {label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {GROUPS.map(({ kind, label, icon: Icon }) => {
              const hits = results.filter((hit) => hit.kind === kind);
              return hits.length > 0 ? (
                <CommandGroup key={kind} heading={t(`header.search.${label}`)}>
                  {hits.map((hit) => (
                    <CommandItem
                      key={`${kind}:${hit.id}:${hit.label}:${hit.context}`}
                      value={`${kind}:${hit.id}:${hit.label}:${hit.context}`}
                      onSelect={() =>
                        go(
                          hit.kind === "UNIT"
                            ? `/units/${hit.id}`
                            : `/leases/${hit.id}${hit.kind === "TENANT" ? "#parties" : ""}`,
                        )
                      }
                    >
                      <Icon aria-hidden />
                      <span>{hit.label}</span>
                      <span className="text-muted-foreground ml-auto text-xs">{hit.context}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null;
            })}
            {open && query.trim() === debounced && buildingHits.length > 0 ? (
              <CommandGroup heading={t("header.search.groupBuildings")}>
                {buildingHits.map((building) => (
                  <CommandItem
                    key={building.id}
                    value={building.searchText}
                    onSelect={() => go(`/buildings/${building.id}`)}
                  >
                    <Building2 aria-hidden />
                    <span>{building.label}</span>
                    <span className="text-muted-foreground ml-auto text-xs">{building.city}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
