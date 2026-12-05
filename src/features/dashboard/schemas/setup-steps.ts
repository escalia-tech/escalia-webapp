import type { SetupStepCode } from "./dashboard.schema";

/**
 * Where each step of "Configurer Escalia" is done (FR-PORT-05 BR-6): the screen that already exists for it, with no
 * new page. A unit test checks that every target is a real route.
 */
export const SETUP_STEP_SCREEN: Record<
  SetupStepCode,
  "/buildings/new" | "/leases" | "/payments" | "/settings/organization"
> = {
  PROFILE: "/settings/organization",
  BUILDING: "/buildings/new",
  DEPOSIT_EMAIL: "/settings/organization",
  LEASE: "/leases",
  INVITATION: "/leases",
  FIRST_PAYMENT: "/payments",
};
