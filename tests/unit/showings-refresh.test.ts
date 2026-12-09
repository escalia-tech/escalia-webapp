import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));

const { LANDLORD_PAGES, refresh, TENANT_PAGES } = await import("@/features/showings/server/refresh");

describe("showings: the pages read again after a change", () => {
  beforeEach(() => revalidatePath.mockReset());

  it("refreshes the unit page and the building pages, by their route patterns, after a landlord change", () => {
    const outcome = { status: "done" } as const;
    expect(refresh(outcome, LANDLORD_PAGES)).toBe(outcome);
    expect(revalidatePath.mock.calls).toEqual([
      ["/[locale]/(app)/units/[unitId]", "page"],
      ["/[locale]/(app)/buildings/[id]", "page"],
      ["/[locale]/(app)/buildings", "page"],
    ]);
  });

  it("refreshes the tenant's lease page after a tenant change", () => {
    refresh({ status: "done" }, TENANT_PAGES);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
  });

  it("refreshes nothing when the change was refused", () => {
    refresh({ status: "refused", message: "Refusé" }, LANDLORD_PAGES);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
