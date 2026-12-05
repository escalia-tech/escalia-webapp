"use client";

import { useTransition } from "react";

import { useRouter } from "next/navigation";

import { RotateCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";

/**
 * UX audit PR-2: the place of a section that could not be loaded. It names the section, says the rest of the page is
 * fine, and offers "Réessayer" (NN9: recognize, diagnose, recover).
 */
export function SectionError({ title }: { title: string }) {
  const t = useTranslations("common.section");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <section aria-label={title}>
      <Callout tone="warning" title={t("title", { section: title })}>
        <div className="grid gap-2">
          <span>{t("body")}</span>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              aria-busy={pending}
              onClick={() => start(() => router.refresh())}
            >
              <RotateCwIcon aria-hidden />
              {t("retry")}
            </Button>
          </div>
        </div>
      </Callout>
    </section>
  );
}
