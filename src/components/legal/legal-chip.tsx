"use client";

import { useRef } from "react";

import { ScaleIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { type Audience, articleForRule } from "@/features/rights/schemas/rights.schema";
import { Link } from "@/i18n/navigation";

type LegalChipProps = {
  /** The legal source, for example "C.c.Q., art. 1904". */
  citation: string;
  /** The rule's title, shown at the top of the panel. */
  title: string;
  sentence: string;
  alternative?: string | null;
  /** The rule behind the chip: the panel links to the guide's article on it (FR-TEN-06 BR-6). */
  ruleKey?: string;
  /** Whose side of the guide the link opens. */
  audience?: Audience;
};

/**
 * FR-JUR-02 BR-6, BR-7, AC-7: the legal source as a chip. It is a button: Enter, Space, a click or a tap opens the
 * "En savoir plus" panel and moves the focus into it; Escape closes it and gives the focus back to the chip.
 */
export function LegalChip({ citation, title, sentence, alternative, ruleKey, audience = "TENANT" }: LegalChipProps) {
  const t = useTranslations("rules.chip");
  const legal = useTranslations("common.legalDisclaimer");
  const panel = useRef<HTMLElement>(null);
  const article = ruleKey ? articleForRule(ruleKey, audience) : null;
  return (
    <Popover>
      <PopoverTrigger
        className="border-border bg-secondary text-secondary-foreground focus-visible:ring-ring relative inline-flex min-h-6 items-center gap-1 rounded-full border px-2 align-middle text-xs font-medium after:absolute after:-inset-x-1 after:-inset-y-2.5 focus-visible:ring-2 focus-visible:outline-none pointer-coarse:after:-inset-y-3"
        aria-label={t("open", { citation })}
      >
        <ScaleIcon aria-hidden className="size-3" />
        {citation}
      </PopoverTrigger>
      <PopoverContent
        className="w-80 max-w-[calc(100vw-2rem)]"
        aria-label={t("panel")}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          panel.current?.focus();
        }}
      >
        <section ref={panel} className="grid gap-2 outline-none" tabIndex={-1} data-testid="legal-panel">
          <h3 className="font-semibold">{title}</h3>
          <p>{sentence}</p>
          {alternative ? <p>{alternative}</p> : null}
          <p className="text-muted-foreground text-xs">{citation}</p>
          {article ? (
            <Link
              href={`/droits/${article}` as `/${string}`}
              className="text-sm font-medium underline underline-offset-4"
            >
              {t("learnMore")}
            </Link>
          ) : null}
          <p className="text-muted-foreground text-xs">{t("disclaimer")}</p>
          <Link href="/legal-help" className="text-sm font-medium underline underline-offset-4">
            {legal("title")}
          </Link>
        </section>
      </PopoverContent>
    </Popover>
  );
}
