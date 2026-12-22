import { z } from "zod";

export const inboxItemSchema = z.object({
  threadId: z.string().uuid(),
  type: z.enum(["LEASE", "REPAIR", "ARREARS", "GENERAL"]),
  leaseId: z.string().uuid().nullable().optional(),
  repairRequestId: z.string().uuid().nullable().optional(),
  arrearsCaseId: z.string().uuid().nullable().optional(),
  subjectOrAddress: z.string().nullable().optional(),
  lastMessagePreview: z.string().max(120).nullable().optional(),
  unreadCount: z.number().int().nonnegative(),
  lastMessageAt: z.string().datetime({ offset: true }).nullable().optional(),
  lastAuthorName: z.string().nullable().optional(),
  readOnly: z.boolean(),
});

export const inboxSchema = z.object({
  items: z.array(inboxItemSchema),
  pageInfo: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalCount: z.number().int().nonnegative(),
  }),
});

export type InboxItem = z.infer<typeof inboxItemSchema>;
export type Inbox = z.infer<typeof inboxSchema>;
