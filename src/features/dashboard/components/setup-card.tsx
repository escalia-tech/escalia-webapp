"use client";

import { useState, useTransition } from "react";

import { Circle, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";

import type { DashboardPage } from "../schemas/dashboard.schema";
import { SETUP_STEP_SCREEN } from "../schemas/setup-steps";
import { chooseSetupAction } from "../server/setup.actions";

type Setup = NonNullable<DashboardPage["setup"]>;

/**
 * FR-PORT-05: "Configurer Escalia", the checklist at the top of the dashboard of a new landlord. The next step is the
 * main action, any step can be put off, the card can be hidden and shown again, and a completion card closes it.
 */
export function SetupCard({ setup }: { setup: Setup }) {
  const t = useTranslations("dashboard.setup");
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  // Optimistic: a skip or a dismiss shows at once and is taken back only if the server refuses it.
  const [localDismissed, setLocalDismissed] = useState<boolean | undefined>(undefined);
  const dismissed = localDismissed ?? setup.dismissed;
  const [localSkipped, setLocalSkipped] = useState<string | undefined>(undefined);

  function choose(choice: "skip" | "dismiss" | "reopen" | "complete", step?: string) {
    if (choice === "dismiss") setLocalDismissed(true);
    if (choice === "reopen") setLocalDismissed(false);
    if (choice === "skip") setLocalSkipped(step);
    start(async () => {
      const outcome = await chooseSetupAction(choice, step);
      setFailed(outcome.status !== "done");
      if (outcome.status !== "done") {
        if (choice === "dismiss" || choice === "reopen") setLocalDismissed(choice === "reopen");
        setLocalSkipped(undefined);
      }
    });
  }

  if (dismissed) {
    return (
      <div className="mt-4">
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => choose("reopen")}>
          {t("reopen")}
        </Button>
      </div>
    );
  }

  if (setup.allDone) {
    return (
      <Card className="mt-4" data-testid="setup-complete">
        <CardHeader>
          <CardTitle>{t("complete.title")}</CardTitle>
          <CardDescription>{t("complete.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" disabled={pending} onClick={() => choose("complete")}>
            {t("complete.close")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mt-4" data-testid="setup-card">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("progress", { done: setup.done, total: setup.steps.length })}</CardDescription>
        <Progress value={Math.round((setup.done / setup.steps.length) * 100)} aria-label={t("title")} />
      </CardHeader>
      <CardContent className="grid gap-3">
        {failed ? <Callout tone="danger">{t("failed")}</Callout> : null}
        <ol className="grid gap-3">
          {setup.steps.map((raw) => {
            const step =
              raw.code === localSkipped && raw.state === "TODO" ? { ...raw, state: "SKIPPED" as const } : raw;
            return (
              <li key={step.code} className="flex flex-wrap items-center gap-3" data-state={step.state}>
                {step.state === "DONE" ? (
                  <CircleCheck className="text-primary size-5" aria-hidden />
                ) : (
                  <Circle className="text-muted-foreground size-5" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {t(`steps.${step.code}.title`)}
                    {step.state === "SKIPPED" ? (
                      <span className="text-muted-foreground ml-2 font-normal">{t("skipped")}</span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground text-xs">{t(`steps.${step.code}.help`)}</p>
                </div>
                {step.state === "DONE" ? null : (
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant={step.code === setup.next ? "default" : "outline"}>
                      <Link href={SETUP_STEP_SCREEN[step.code]}>{t(`steps.${step.code}.action`)}</Link>
                    </Button>
                    {step.state === "TODO" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => choose("skip", step.code)}
                      >
                        {t("later")}
                      </Button>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => choose("dismiss")}>
            {t("dismiss")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
