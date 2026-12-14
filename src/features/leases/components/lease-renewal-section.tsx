import { SectionError } from "@/components/feedback/section-error";
import type { Loaded } from "@/server/bff-pages/sections";

import type { CalculationChoice, ModificationNotice } from "../schemas/renewal-notices.schema";
import { RenewalNoticePanel } from "./renewal-notice-panel";

/** Keeps an unavailable statutory notice or calculator read visible on the landlord lease. */
export function LeaseRenewalSection({
  leaseId,
  currentRentCents,
  notices,
  calculations,
  noticeTitle,
  calculationTitle,
}: {
  leaseId: string;
  currentRentCents: number;
  notices: Loaded<ModificationNotice[]>;
  calculations: Loaded<CalculationChoice[]> | undefined;
  noticeTitle: string;
  calculationTitle: string;
}) {
  if (!notices.ok) return <SectionError title={noticeTitle} />;
  return (
    <>
      <RenewalNoticePanel
        leaseId={leaseId}
        currentRentCents={currentRentCents}
        notices={notices.value}
        calculations={calculations?.ok ? calculations.value : []}
      />
      {calculations && !calculations.ok ? <SectionError title={calculationTitle} /> : null}
    </>
  );
}
