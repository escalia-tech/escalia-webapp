"use client";

import { useState, useTransition } from "react";

import { Circle, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";

import type { DashboardPage, SetupStepCode } from "../schemas/dashboard.schema";
import { chooseSetupAction } from "../server/setup.actions";

type Setup = NonNullable<DashboardPage["setup"]>;

/** Where each step is done (FR-PORT-05 BR-6): the screen that already exists for it, with no new page. */
const WHERE: Record<SetupStepCode, "/buildings/new" | "/leases" | "/payments" | "/organization"> = {
  PROFILE: "/organization",
  BUILDING: "/buildings/new",
  DEPOSIT_EMAIL: "/organization",
  LEASE: "/leases",
  INVITATION: "/leases",
  FIRST_PAYMENT: "/payments",
};

/**
 * FR-PORT-05: "Configurer Escalia", the checklist at the top of the dashboard of a new landlord. The next step is the
 * main action, any step can be put off, the card can be hidden and shown again, and a completion card closes it.
 */
export function SetupCard({ setup }: { setup: Setup }) {
  const t = useTranslations("dashboard.setup");
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  function choose(choice: "skip" | "dismiss" | "reopen" | "complete", step?: string) {
    start(async () => {
      const outcome = await chooseSetupAction(choice, step);
      setFailed(outcome.status !== "done");
    });
  }

  if (setup.dismissed) {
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
          {setup.steps.map((step) => (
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
                    <Link href={WHERE[step.code]}>{t(`steps.${step.code}.action`)}</Link>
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
          ))}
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
