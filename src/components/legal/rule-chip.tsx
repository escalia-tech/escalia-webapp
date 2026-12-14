"use client";

import { useTranslations } from "next-intl";

import type { Audience } from "@/features/rights/schemas/rights.schema";

import { LegalChip } from "./legal-chip";

/**
 * The rules a screen cites without asking the core (UX audit PR-15). Citations and words are those of the core's
 * rule catalogue (`rules/CA-QC`, explanations.yaml), copied to `rules.known` in the messages.
 */
const KNOWN = {
  entryNotice: { ruleKey: "entry.notice_hours", citation: "C.c.Q., art. 1931" },
  urgentEntry: { ruleKey: "entry.urgent.max_per_30_days", citation: "C.c.Q., art. 1931, 1934" },
  majorWork: { ruleKey: "works.major.notice_days", citation: "C.c.Q., art. 1922" },
  deposit: { ruleKey: "lease.deposit.allowed", citation: "C.c.Q., art. 1904" },
  renewalNotice: { ruleKey: "renewal.notice_window.12_months_or_more", citation: "C.c.Q., art. 1942" },
  arrearsTermination: { ruleKey: "arrears.termination_threshold", citation: "C.c.Q., art. 1971" },
  rentIncrease: { ruleKey: "rent_increase.method", citation: "Règlement sur les critères de fixation de loyer" },
} as const;

export type KnownRule = keyof typeof KNOWN;

export function RuleChip({ rule, audience = "LANDLORD" }: { rule: KnownRule; audience?: Audience }) {
  const t = useTranslations("rules.known");
  const { ruleKey, citation } = KNOWN[rule];
  return (
    <LegalChip
      citation={citation}
      title={t(`${rule}.title`)}
      sentence={t(`${rule}.sentence`)}
      alternative={t(`${rule}.alternative`)}
      ruleKey={ruleKey}
      audience={audience}
    />
  );
}
