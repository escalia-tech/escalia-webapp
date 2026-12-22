export type InboxPageFilters = {
  unread?: boolean;
  buildingId?: string;
  leaseId?: string;
  type?: string;
};

export function inboxPageHref(tenant: boolean, page: number, filters: InboxPageFilters): string {
  const params = new URLSearchParams();
  if (filters.unread) params.set("unread", "true");
  if (tenant && filters.leaseId) params.set("leaseId", filters.leaseId);
  if (!tenant && filters.buildingId) params.set("buildingId", filters.buildingId);
  if (!tenant && filters.type) params.set("type", filters.type);
  params.set("page", String(page));
  return `${tenant ? "/tenant/messages" : "/messages"}?${params.toString()}`;
}
