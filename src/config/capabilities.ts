/**
 * What a member may do in the organization they work in: one flag per permission of Escalia in Tisseria's catalogue,
 * as the BFF shell sends them (`ShellCapabilities` in escalia-bff `pages.yaml`). The webapp never handles permission
 * codes, only these flags. Hiding a button is not access control: the core refuses every call on its own.
 */
export const CAPABILITY_FLAGS = [
  "canCreateCollaborators",
  "canReadMemberships",
  "canRemoveMemberships",
  "canSuspendMemberships",
  "canActivateMemberships",
  "canEditMemberships",
  "canEditMembershipRoles",
  "canReadRoles",
  "canReadOrganization",
  "canEditOrganization",
  "canManageOrganizationConsents",
  "canReadLeases",
  "canEditLeases",
  "canInviteLeases",
  "canSignLeases",
  "canManageLeaseEvents",
  "canSendLetters",
  "canReadBuildings",
  "canEditBuildings",
  "canArchiveBuildings",
  "canReadServiceContracts",
  "canEditServiceContracts",
  "canReadImports",
  "canEditImports",
  "canConfirmImports",
  "canReadRenewals",
  "canEditRenewals",
  "canIssueRenewalNotices",
  "canReadListings",
  "canEditListings",
  "canReadApplications",
  "canDecideApplications",
  "canEditApplicationSettings",
  "canReadLedger",
  "canRecordPayments",
  "canAdjustLedger",
  "canEditRent",
  "canIssueReceipts",
  "canReadPaymentSettings",
  "canEditPaymentSettings",
  "canEditDepositEmail",
  "canReadArrears",
  "canEditArrears",
  "canIssueArrearsNotices",
  "canEditArrearsSettings",
  "canCreateEvidencePacks",
  "canReadMaintenance",
  "canEditMaintenance",
  "canIssueEntryNotices",
  "canReadMessages",
  "canSendMessages",
  "canExportMessages",
  "canReadBuildingNotices",
  "canPublishBuildingNotices",
  "canReadDocuments",
  "canUploadDocuments",
  "canShareDocuments",
  "canExportDocuments",
  "canManageLegalHolds",
] as const;

export type CapabilityFlag = (typeof CAPABILITY_FLAGS)[number];

export type Capabilities = Readonly<Record<CapabilityFlag, boolean>>;

/** Flags with only the given ones on (tests and fixtures). */
export function capabilitiesWith(...on: readonly CapabilityFlag[]): Capabilities {
  return Object.fromEntries(CAPABILITY_FLAGS.map((flag) => [flag, on.includes(flag)])) as Capabilities;
}
