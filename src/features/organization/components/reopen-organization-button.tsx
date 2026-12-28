"use client";

import { useState, useTransition } from "react";

import { Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";

import type { ClosureOutcome } from "../schemas/organization.schema";
import { reopenOrganizationAction } from "../server/organization.actions";

/** FR-PORT-07 BR-9: the owner reopens the organization during the grace period; everything is as it was. */
export function ReopenOrganizationButton({ graceEnds }: { graceEnds: string }) {
  const t = useTranslations("organization.closure.closed");
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ClosureOutcome | undefined>(undefined);

  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          onClick={() => start(async () => setOutcome(await reopenOrganizationAction()))}
          disabled={pending}
        >
          {pending ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
          {t("reopen")}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t("reopenHint", { date: graceEnds })}</p>
      <div aria-live="polite">
        {outcome?.status === "done" ? <Callout tone="success">{t("reopened")}</Callout> : null}
        {outcome?.status === "refused" ? (
          <Callout tone="danger" role="alert">
            {outcome.message ?? t("refused")}
          </Callout>
        ) : null}
      </div>
    </div>
  );
}
