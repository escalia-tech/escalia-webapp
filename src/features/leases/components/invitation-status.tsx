"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { InvitationState } from "../schemas/leases.schema";

/** Shared landlord-facing invitation state for lease and unit views (FR-TEN-01 BR-11). */
export function InvitationStatus({ state }: { state: InvitationState }) {
  const t = useTranslations("leases.invitations.status");
  const format = useFormatter();
  const date = (value: Date) => format.dateTime(value, { dateStyle: "medium" });
  switch (state.kind) {
    case "joined":
      return <span>{t("joined", { date: date(state.at) })}</span>;
    case "invited":
      return <span>{t("invited", { date: date(state.at), until: date(state.until) })}</span>;
    case "expired":
      return <span className="text-destructive">{t("expired", { date: date(state.at) })}</span>;
    default:
      return <span>{t(state.kind)}</span>;
  }
}
