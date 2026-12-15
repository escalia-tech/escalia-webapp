import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const postBffAction = vi.fn();
const revalidatePath = vi.fn();

vi.mock("@/server/bff-pages/client", () => ({ postBffAction }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const buildingId = "0197a000-0000-7000-8000-000000000001";

function form(label: string) {
  const data = new FormData();
  data.set("label", label);
  return data;
}

describe("addUnit action", () => {
  beforeEach(() => {
    vi.resetModules();
    postBffAction.mockReset();
    revalidatePath.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects invalid ids and labels before calling the BFF", async () => {
    const { addUnit } = await import("@/features/portfolio/server/add-unit.action");

    await expect(addUnit("not-a-uuid", null, form("4"))).resolves.toEqual({ status: "invalid" });
    await expect(addUnit(buildingId, null, form(" "))).resolves.toEqual({ status: "invalid" });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("creates a unit, normalizes its label, and revalidates the building page", async () => {
    postBffAction.mockResolvedValue({ ok: true });
    const { addUnit } = await import("@/features/portfolio/server/add-unit.action");

    await expect(addUnit(buildingId, null, form("  4  "))).resolves.toEqual({ status: "created" });
    expect(postBffAction).toHaveBeenCalledWith(
      "units.add",
      `/actions/add-units/${buildingId}`,
      { label: "4" },
      "fr-CA",
    );
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/buildings/[id]", "page");
  });

  it("returns BFF refusals and recovers from an unavailable BFF", async () => {
    postBffAction.mockResolvedValueOnce({ ok: false, message: "Non." });
    const { addUnit } = await import("@/features/portfolio/server/add-unit.action");

    await expect(addUnit(buildingId, null, form("4"))).resolves.toEqual({ status: "refused", message: "Non." });
    expect(revalidatePath).not.toHaveBeenCalled();

    postBffAction.mockRejectedValueOnce(new Error("offline"));
    await expect(addUnit(buildingId, null, form("4"))).resolves.toEqual({ status: "unavailable" });
  });
});
