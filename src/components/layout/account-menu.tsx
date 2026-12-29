"use client";

import { useState } from "react";

import { Building2, LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { writeLocaleSessionOverride } from "@/components/layout/locale-switcher";
import { useNavAudience } from "@/components/layout/nav-audience";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { chooseOrganizationAction } from "@/features/organization/server/switch-organization.actions";
import { LOCALE_META } from "@/i18n/config";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { isAppLocale, locales } from "@/i18n/routing";
import { bffFetch } from "@/lib/bff-client";
import { getClientLogger } from "@/lib/observability/logger/logger.client";

const logger = getClientLogger("account-menu");

const THEMES = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
] as const;

const ROLES = ["OWNER", "CO_OWNER", "MANAGER", "ACCOUNTANT", "MAINTENANCE", "VIEWER"] as const;

function isRole(role: string): role is (typeof ROLES)[number] {
  return (ROLES as readonly string[]).includes(role);
}

interface AccountMenuProps {
  user: { displayName: string; initials: string; kind?: "demo" | "account" };
}

/**
 * Account menu of the signed-in person (account or demo session). On narrow screens (< md) the language and theme
 * controls move inside this menu to keep the header usable down to 320px.
 */
export function AccountMenu({ user }: AccountMenuProps) {
  const t = useTranslations("shell.header");
  const tc = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [leaving, setLeaving] = useState(false);
  const { organizations = [], organizationId } = useNavAudience();
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);

  async function chooseOrganization(next: string) {
    if (next === organizationId) return;
    setSwitching(true);
    setSwitchFailed(false);
    const { ok } = await chooseOrganizationAction(next);
    setSwitching(false);
    if (ok) router.refresh();
    else setSwitchFailed(true);
  }

  async function leaveDemo() {
    setLeaving(true);
    try {
      // An account session signs out at the BFF (and Tisseria); the demo session only leaves the demo.
      const path: `/api/bff/${string}` =
        user.kind === "account" ? "/api/bff/account/session" : `/api/bff/demo/session?locale=${locale}`;
      const { redirectTo } = await bffFetch<{ redirectTo: string }>(path, { method: "DELETE" });
      window.location.assign(redirectTo);
    } catch (error) {
      setLeaving(false);
      logger.warn("auth.session.leave_failed", { reason: error instanceof Error ? error.name : "unknown" });
    }
  }

  function changeLocale(next: string) {
    if (!isAppLocale(next) || next === locale) return;
    writeLocaleSessionOverride(next);
    router.replace(pathname, { locale: next });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={`${user.initials} — ${t("account.label")}`}
        >
          <Avatar size="sm">
            <AvatarFallback className="bg-secondary text-secondary-foreground text-xs font-semibold">
              {user.initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="text-foreground text-sm font-medium">{user.displayName}</span>
          {user.kind === "account" ? null : (
            <span className="text-muted-foreground text-xs">{t("account.demoSession")}</span>
          )}
        </DropdownMenuLabel>
        {organizations.length > 1 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-muted-foreground text-xs">
              {t("account.organizations")}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={organizationId ?? ""}
              onValueChange={(next) => void chooseOrganization(next)}
            >
              {organizations.map((organization) => (
                <DropdownMenuRadioItem key={organization.id} value={organization.id} disabled={switching}>
                  <Building2 aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{organization.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {isRole(organization.role) ? t(`account.roles.${organization.role}`) : organization.role}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            {switchFailed ? (
              <p role="alert" className="text-destructive px-2 py-1 text-xs">
                {t("account.switchFailed")}
              </p>
            ) : null}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/settings/profile">
              <Settings aria-hidden />
              {t("account.settings")}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <div className="md:hidden">
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-muted-foreground text-xs">{tc("locale.label")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
            {locales.map((code) => (
              <DropdownMenuRadioItem key={code} value={code} lang={LOCALE_META[code].htmlLang}>
                {LOCALE_META[code].nativeName}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-muted-foreground text-xs">{tc("theme.label")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
            {THEMES.map(({ value, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon aria-hidden />
                {tc(`theme.${value}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </div>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={leaving}
          onSelect={(event) => {
            event.preventDefault();
            void leaveDemo();
          }}
        >
          <LogOut aria-hidden />
          {leaving ? t("account.leaving") : t(user.kind === "account" ? "account.signOut" : "account.leaveDemo")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
