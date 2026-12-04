import "server-only";

import { isSelfHelpBlocked } from "@/lib/self-help";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type BuildingNotice,
  isId,
  type NoticeOutcome,
  noticeListSchema,
  parseCorrection,
  parseNotice,
  type TenantNotice,
  tenantNoticeListSchema,
} from "../schemas/notices.schema";

/** The notices of a building are a card of its page: when they cannot be read the rest of the page still shows (null). */
export async function fetchBuildingNotices(buildingId: string, language: string): Promise<BuildingNotice[] | null> {
  try {
    const page = await fetchBffPage(
      "building.notices",
      `/pages/buildings/${encodeURIComponent(buildingId)}/notices`,
      noticeListSchema,
      { language },
    );
    return page.items;
  } catch {
    return null;
  }
}

/** What the tenant was told, newest first; reading a notice not yet opened tells the landlord it was seen. */
export async function fetchTenantNotices(language: string): Promise<TenantNotice[] | null> {
  try {
    const page = await fetchBffPage("tenant.notices", "/pages/my-building-notices", tenantNoticeListSchema, {
      language,
    });
    await Promise.all(page.items.filter((one) => !one.opened).map((one) => markOpened(one.id, language)));
    return page.items;
  } catch {
    return null;
  }
}

async function markOpened(noticeId: string, language: string): Promise<void> {
  try {
    await fetchBffPage(
      "tenant.notice",
      `/pages/my-building-notices/${encodeURIComponent(noticeId)}`,
      tenantNoticeListSchema.shape.items.element,
      { language },
    );
  } catch {
    // The list is already shown; the landlord sees it as read the next time.
  }
}

function outcomeOf(result: Awaited<ReturnType<typeof postBffAction>>): NoticeOutcome {
  if (result.ok) return { status: "done" };
  return isSelfHelpBlocked(result.code)
    ? { status: "refused", message: result.message, selfHelp: true }
    : { status: "refused", message: result.message };
}

/** "Publier": a notice to the tenants of a building, to every unit or to those chosen. */
export async function publishNotice(
  buildingId: string,
  form: FormData,
  language: string,
  unitIds: string[],
): Promise<NoticeOutcome> {
  if (!isId(buildingId) || !unitIds.every(isId)) return { status: "invalid", reason: "id" };
  const draft = parseNotice(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction(
      "building.notices.publish",
      `/actions/publish-building-notice/${buildingId}`,
      { ...draft.body, unitIds },
      language,
    ),
  );
}

/** "Corriger": a correction that the tenants see under the notice. */
export async function correctNotice(noticeId: string, form: FormData, language: string): Promise<NoticeOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  const draft = parseCorrection(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction("building.notices.update", `/actions/update-building-notice/${noticeId}`, draft.body, language),
  );
}

/** "Annuler": the notice is withdrawn and the tenants are told. */
export async function cancelNotice(noticeId: string, language: string): Promise<NoticeOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("building.notices.cancel", `/actions/cancel-building-notice/${noticeId}`, {}, language),
  );
}

/** "Épingler": keeps the notice on top of the list while it applies. */
export async function pinNotice(noticeId: string, pinned: boolean, language: string): Promise<NoticeOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("building.notices.pin", `/actions/pin-building-notice/${noticeId}`, { pinned }, language),
  );
}
