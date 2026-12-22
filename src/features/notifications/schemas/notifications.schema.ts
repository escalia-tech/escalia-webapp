import { z } from "zod";

import { repairPath } from "@/features/repairs/schemas/repairs.schema";

import type { AppNotification } from "../types";

/** The notification centre of escalia-bff (`NotificationsPage` in `pages.yaml`). */
export const CATEGORIES = ["LEGAL", "ACCOUNT", "URGENT", "OPERATIONAL", "DIGEST"] as const;
export const CHANNELS = ["IN_APP", "EMAIL", "WEB_PUSH"] as const;
export const DIGEST_FREQUENCIES = ["DAILY", "WEEKLY", "OFF"] as const;

const notificationSchema = z.object({
  id: z.string(),
  code: z.string(),
  category: z.enum(CATEGORIES),
  title: z.string(),
  body: z.string(),
  createdAt: z.string(),
  readAt: z.string().nullish(),
  data: z.record(z.string(), z.string()).nullish(),
});

export const notificationsPageSchema = z.object({
  items: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type NotificationsPage = z.infer<typeof notificationsPageSchema>;

type Href = AppNotification["href"];
type Data = Record<string, string> | null | undefined;

/** A UUID from the data, or nothing: an id never carries a path. */
function id(data: Data, key: string): string | undefined {
  const parsed = z.uuid().safeParse(data?.[key]);
  return parsed.success ? parsed.data : undefined;
}

const tenantLease = (lease: string, tab?: string): Href => (tab ? `/tenant/${lease}?tab=${tab}` : `/tenant/${lease}`);

/** For a code that reaches both sides, the side the core names; the lease page of that side. */
function leaseFor(data: Data, tenantPage: (lease: string) => Href): Href {
  const lease = id(data, "leaseId");
  if (!lease) return undefined;
  return data?.side === "TENANT" ? tenantPage(lease) : `/leases/${lease}`;
}

/** Codes whose target is one fixed page. */
const FIXED: Record<string, Href> = {
  PAYMENT_SIGNALLED: "/payments",
  PAYMENT_SIGNAL_PENDING: "/payments",
  RENT_LATE_LANDLORD: "/payments",
  ARREARS_CASE_NEEDS_ACTION: "/payments",
  ORG_MEMBER_JOINED: "/settings/organization",
  EMAIL_INVALID: "/settings/notifications",
  SIGNING_COMPLETED: "/documents",
  // Tenant notices of a building or a visit: shown at the top of the tenant's lease (one lease opens directly).
  BUILDING_NOTICE: "/tenant",
  BUILDING_NOTICE_UPDATED: "/tenant",
  BUILDING_NOTICE_CANCELLED: "/tenant",
  ENTRY_NOTICE: "/tenant",
  ENTRY_NOTICE_CANCELLED: "/tenant",
  ENTRY_NOTICE_AGREEMENT_REQUESTED: "/tenant",
  URGENT_ENTRY_DONE: "/tenant",
  MAJOR_WORK_NOTICE: "/tenant",
};

/** Codes told to a tenant about their lease, and the tab that shows it. */
const TENANT_LEASE: Record<string, string | undefined> = {
  RENT_DUE_SOON: "payments",
  RENT_LATE: "payments",
  RENT_CHANGED: "payments",
  LEDGER_CHARGE_ADDED: "payments",
  PAYMENT_RECORDED: "payments",
  RECEIPT_ISSUED: "payments",
  RECEIPT_VOIDED: "payments",
  ANNUAL_STATEMENT_READY: "payments",
  PAYMENT_SIGNAL_REJECTED: "payments",
  PAYMENT_METHODS_CHANGED: "payments",
  PAYMENT_METHOD_REMOVAL_REQUESTED: "payments",
  RENT_SPLIT_PROPOSED: "lease",
  LEASE_LANGUAGE_CHOICE: undefined,
  LETTER_RECEIVED: "documents",
};

/** Codes told to a landlord about one lease. */
const LANDLORD_LEASE = new Set([
  "LEASE_ENDING",
  "TENANT_JOINED",
  "NEW_INVITATION_REQUESTED",
  "TENANT_INVITATION_PENDING",
  "PAYMENT_METHOD_REQUESTED",
  "MODIFICATION_ANSWERED",
  "MODIFICATION_REFUSED",
  "ASSIGNMENT_DEADLINE_REMINDER",
  "ASSIGNMENT_DEEMED_ACCEPTED",
  "NON_RENEWAL_RECEIVED",
  "LEASE_ASSIGNED",
]);

const SIGNING = new Set([
  "SIGNATURE_REQUESTED",
  "SIGNATURE_REMINDER",
  "SIGNING_DECLINED",
  "SIGNING_CHANGED",
  "SIGNING_WITHDRAWN",
]);

const REPAIRS: Record<string, "tenant" | "landlord"> = {
  REPAIR_REQUESTED: "landlord",
  REPAIR_REQUESTED_URGENT: "landlord",
  REPAIR_REOPENED: "landlord",
  REPAIR_REQUEST_CONFIRMATION: "tenant",
  REPAIR_STATE_CHANGED: "tenant",
};

const ARREARS_REMINDERS = new Set(["ARREARS_REMINDER_CORDIAL", "ARREARS_REMINDER_NEUTRE", "ARREARS_REMINDER_FERME"]);

/** A renewal notice: the tenant reads it on its own page, the landlord on the lease. */
function renewalHref(code: string, data: Data): Href {
  const lease = id(data, "leaseId");
  const notice = id(data, "noticeId");
  if (!lease) return undefined;
  const tenant = code === "MODIFICATION_NOTICE_RECEIVED" || data?.side === "TENANT";
  if (!tenant) return `/leases/${lease}`;
  return notice ? `/tenant/${lease}/notices/${notice}` : tenantLease(lease);
}

/** A payment plan: the case for the landlord; the tenant's payments for the tenant. */
function planHref(data: Data): Href {
  const target = id(data, "caseId");
  if (!target) return undefined;
  return data?.side === "TENANT" ? "/tenant" : `/payments/arrears/${target}`;
}

/** Codes linked with one id of their own. */
function ownIdHref(code: string, data: Data): Href {
  switch (code) {
    case "IMPORT_READY_FOR_REVIEW":
    case "IMPORT_COMPLETED": {
      const batch = id(data, "batchId");
      return batch ? `/imports/leases/${batch}` : undefined;
    }
    case "IMPORTED_LEASE_TO_CONFIRM": {
      const file = id(data, "fileId");
      return file ? `/imports/leases/files/${file}` : undefined;
    }
    case "MAINTENANCE_DUE_SOON": {
      const building = id(data, "buildingId");
      return building ? `/buildings/${building}` : undefined;
    }
    case "ENTRY_NOTICE_AGREED":
    case "ENTRY_OTHER_TIME_PROPOSED": {
      const unit = id(data, "unitId");
      return unit ? `/units/${unit}` : undefined;
    }
    case "FORMAL_NOTICE_DELIVERED": {
      const lease = id(data, "leaseId");
      const target = id(data, "caseId");
      return lease && target ? `/tenant/${lease}/demands/${target}` : undefined;
    }
    default:
      return undefined;
  }
}

/** Links are built from known codes and validated identifiers. Template data can never supply a URL. */
function notificationHref(code: string, data: Data): Href {
  if (code in FIXED) return FIXED[code];
  if (code in TENANT_LEASE) {
    const lease = id(data, "leaseId");
    return lease ? tenantLease(lease, TENANT_LEASE[code]) : undefined;
  }
  if (LANDLORD_LEASE.has(code)) {
    const lease = id(data, "leaseId");
    return lease ? `/leases/${lease}` : undefined;
  }
  if (ARREARS_REMINDERS.has(code)) {
    const lease = id(data, "leaseId");
    return lease ? `/tenant/${lease}?tab=payments#tenant-rent-title` : undefined;
  }
  if (SIGNING.has(code)) {
    const request = id(data, "requestId");
    return request ? `/sign/${request}` : undefined;
  }
  if (code in REPAIRS) {
    const repair = id(data, "repairId");
    return repair ? `${repairPath(REPAIRS[code] ?? "tenant")}/${repair}` : undefined;
  }
  switch (code) {
    case "MESSAGE_RECEIVED":
    case "MESSAGE_UNREAD":
      return leaseFor(data, (lease) => `/tenant/${lease}#tenant-messages`);
    case "PAYMENT_METHOD_REQUEST_DECIDED":
      return leaseFor(data, (lease) => tenantLease(lease, "payments"));
    case "MOVE_OUT_STARTED": {
      const lease = id(data, "leaseId");
      if (!lease) return undefined;
      return data?.forTenant ? tenantLease(lease) : `/leases/${lease}`;
    }
    case "MODIFICATION_NOTICE_RECEIVED":
    case "MODIFICATION_DEEMED_ACCEPTED":
      return renewalHref(code, data);
    case "PLAN_INSTALMENT_DUE":
    case "PLAN_AT_RISK":
    case "PLAN_COMPLETED":
      return planHref(data);
    default:
      return ownIdHref(code, data);
  }
}

export function toNotifications(page: NotificationsPage): AppNotification[] {
  return page.items.map(({ data, ...item }) => {
    const href = notificationHref(item.code, data);
    return { ...item, readAt: item.readAt ?? null, ...(href === undefined ? {} : { href }) };
  });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const preferencesSchema = z.object({
  categories: z.array(
    z.object({
      category: z.enum(CATEGORIES),
      channels: z.array(z.enum(CHANNELS)),
      locked: z.boolean(),
    }),
  ),
  digestFrequency: z.enum(DIGEST_FREQUENCIES),
  quietHoursEnabled: z.boolean(),
  quietFrom: z.string().regex(TIME).nullish(),
  quietTo: z.string().regex(TIME).nullish(),
  emailMasked: z.string().nullish(),
  emailInvalid: z.boolean(),
  pushSubscribed: z.boolean(),
  vapidPublicKey: z.string().nullish(),
});
export type NotificationPreferences = z.infer<typeof preferencesSchema>;

/** The preferences screen of escalia-bff (`NotificationPreferencesPage` in `pages.yaml`). */
export const preferencesPageSchema = z.object({ preferences: preferencesSchema });

export interface PreferencesBody {
  categories: { category: "OPERATIONAL"; channels: string[] }[];
  digestFrequency: (typeof DIGEST_FREQUENCIES)[number];
  quietHoursEnabled: boolean;
  quietFrom?: string;
  quietTo?: string;
}

export type ParsedPreferences = { ok: true; body: PreferencesBody } | { ok: false; reason: "digest" | "time" };

/**
 * Reads the preferences form. Official notices, account alerts and urgent repairs are not in it on purpose: they
 * cannot be turned off (FR-COM-02 BR-2), so the form never sends them. The app channel always stays on.
 */
export function parsePreferencesForm(form: FormData): ParsedPreferences {
  const digest = DIGEST_FREQUENCIES.find((value) => value === form.get("digestFrequency"));
  if (!digest) return { ok: false, reason: "digest" };
  const quietHoursEnabled = form.get("quietHoursEnabled") === "on";
  const from = String(form.get("quietFrom") ?? "");
  const to = String(form.get("quietTo") ?? "");
  if (quietHoursEnabled && !(TIME.test(from) && TIME.test(to))) return { ok: false, reason: "time" };
  const channels = ["IN_APP"];
  if (form.get("operationalEmail") === "on") channels.push("EMAIL");
  if (form.get("operationalPush") === "on") channels.push("WEB_PUSH");
  return {
    ok: true,
    body: {
      categories: [{ category: "OPERATIONAL", channels }],
      digestFrequency: digest,
      quietHoursEnabled,
      ...(quietHoursEnabled ? { quietFrom: from, quietTo: to } : {}),
    },
  };
}

const HTTPS = /^https:\/\/\S{1,990}$/;

export interface PushBody {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What a browser's `PushSubscription.toJSON()` gives, checked before it goes to the core (the core checks again). */
export function parsePushSubscription(value: unknown): PushBody | null {
  const parsed = z
    .object({
      endpoint: z.string().regex(HTTPS),
      keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
    })
    .safeParse(value);
  return parsed.success
    ? { endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth }
    : null;
}
