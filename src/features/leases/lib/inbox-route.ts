import type { InboxItem } from "../schemas/inbox.schema";

export function threadHref(item: InboxItem, tenant: boolean): string {
  if (item.repairRequestId)
    return tenant ? `/tenant/repairs/${item.repairRequestId}` : `/maintenance/${item.repairRequestId}`;
  if (item.arrearsCaseId) return `/payments/arrears/${item.arrearsCaseId}`;
  if (item.leaseId) return tenant ? `/tenant/${item.leaseId}` : `/leases/${item.leaseId}`;
  return tenant ? "/tenant" : "/dashboard";
}
