"use client";

import { useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { acceptCoOwnerInvitationAction } from "../server/organization.actions";
import type { AcceptCoOwnerOutcome } from "../server/organization.service";

/** Opening the link changes nothing: the invited person joins only by clicking "Rejoindre" (FR-PORT-01 BR-15). */
export function AcceptCoOwnerInvitation({ token }: { token: string }) {
  const t = useTranslations("organization.accept");
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<AcceptCoOwnerOutcome | undefined>();

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div aria-live="polite">
          {outcome?.status === "invalid" ? <Callout tone="danger">{t("invalid")}</Callout> : null}
          {outcome?.status === "refused" ? (
            <Callout tone="danger">{outcome.reason ? t(outcome.reason) : (outcome.message ?? t("refused"))}</Callout>
          ) : null}
        </div>
        <div>
          <Button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={() => start(async () => setOutcome(await acceptCoOwnerInvitationAction(token)))}
          >
            {t("submit")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
