import "server-only";

import { postBffAction } from "@/server/bff-pages/client";

import { SETUP_STEPS, type SetupStepCode } from "../schemas/dashboard.schema";

export type SetupChoice = "skip" | "dismiss" | "reopen" | "complete";

export type SetupOutcome = { status: "done" } | { status: "invalid" } | { status: "refused" };

const PATHS = {
  dismiss: "/actions/dismiss-setup",
  reopen: "/actions/reopen-setup",
  complete: "/actions/complete-setup",
} as const;

function isStep(value: unknown): value is SetupStepCode {
  return SETUP_STEPS.some((step) => step === value);
}

/** The choices about the "Configurer Escalia" checklist: put a step off, hide the card, show it, close it (FR-PORT-05 BR-3, BR-4). */
export async function chooseSetup(choice: SetupChoice, step: unknown, language: string): Promise<SetupOutcome> {
  if (choice === "skip" && !isStep(step)) return { status: "invalid" };
  const result =
    choice === "skip"
      ? await postBffAction("dashboard.setup.skip", "/actions/skip-setup-step", { step }, language)
      : await postBffAction(`dashboard.setup.${choice}`, PATHS[choice], {}, language);
  return result.ok ? { status: "done" } : { status: "refused" };
}
