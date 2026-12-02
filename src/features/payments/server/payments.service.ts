import "server-only";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage } from "@/server/bff-pages/client";

import {
  type BuildingOverview,
  buildingOverviewSchema,
  type LoyersPage,
  loyersPageSchema,
  type PaymentsPage,
  type PaymentsQuery,
  paymentsPageSchema,
} from "../schemas/payments.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The balances of the leases in force and the chosen month (FR-LEDG-06). The BFF and the core own every rule. */
export function fetchPayments(query: PaymentsQuery, language: string): Promise<PaymentsPage> {
  return fetchBffPage("payments.get", "/pages/payments", paymentsPageSchema, {
    language,
    query: {
      building: query.building,
      late: query.late ? "true" : undefined,
      q: query.q,
      month: query.month,
    },
  });
}

/** The rent grid of one building: its units by the last twelve months. */
export function fetchLoyers(buildingId: string, language: string): Promise<LoyersPage> {
  if (!ID.test(buildingId)) throw new ApplicationError("resource.not_found", "Building not found");
  return fetchBffPage("payments.loyers", `/pages/buildings/${buildingId}/loyers`, loyersPageSchema, { language });
}

/** The finance cards of one building for the current month. */
export function fetchOverview(buildingId: string, language: string): Promise<BuildingOverview> {
  if (!ID.test(buildingId)) throw new ApplicationError("resource.not_found", "Building not found");
  return fetchBffPage("payments.overview", `/pages/buildings/${buildingId}/overview`, buildingOverviewSchema, {
    language,
  });
}
