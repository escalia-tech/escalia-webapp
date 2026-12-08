import { notFound } from "next/navigation";

import { TenantDemandDownload } from "@/features/arrears/components/arrears-workflow";
import { ID } from "@/features/arrears/schemas/arrears.schema";

export default async function TenantDemandPage({ params }: { params: Promise<{ leaseId: string; caseId: string }> }) {
  const { leaseId, caseId } = await params;
  if (!ID.test(leaseId) || !ID.test(caseId)) notFound();
  return <TenantDemandDownload leaseId={leaseId} caseId={caseId} />;
}
