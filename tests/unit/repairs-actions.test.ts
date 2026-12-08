import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getLocale: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  createRepair: vi.fn(),
  updateRepair: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next-intl/server", () => ({ getLocale: mocks.getLocale }));
vi.mock("@/i18n/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/features/repairs/server/repairs.service", () => ({
  createRepair: mocks.createRepair,
  updateRepair: mocks.updateRepair,
}));

import type { RepairFormState } from "@/features/repairs/server/repairs.actions";
import { createRepairAction, updateRepairAction } from "@/features/repairs/server/repairs.actions";

describe("repair server actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getLocale.mockResolvedValue("fr-CA");
  });

  it("returns create validation errors without revalidating or redirecting", async () => {
    const form = new FormData();
    const invalid = { status: "invalid", field: "location" } as const;
    mocks.createRepair.mockResolvedValue(invalid);

    await expect(createRepairAction({ status: "idle" }, form)).resolves.toEqual(invalid);
    expect(mocks.createRepair).toHaveBeenCalledWith(form, "fr-CA");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["fr-CA", "fr-CA"],
    ["invalid-locale", "fr-CA"],
  ])("revalidates and redirects after a successful create in %s", async (language, expectedLocale) => {
    mocks.getLocale.mockResolvedValue(language);
    mocks.createRepair.mockResolvedValue({ status: "done", id: "repair-1" });

    await expect(createRepairAction({ status: "idle" }, new FormData())).resolves.toEqual({ status: "done" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/[locale]/tenant/repairs", "page");
    expect(mocks.redirect).toHaveBeenCalledWith({ href: "/tenant/repairs/repair-1", locale: expectedLocale });
  });

  it("revalidates the tenant detail and list after a successful update", async () => {
    const form = new FormData();
    mocks.updateRepair.mockResolvedValue({ status: "done", id: "repair-1" });

    await expect(updateRepairAction("tenant", "repair-1", "CONFIRM", { status: "idle" }, form)).resolves.toEqual({
      status: "done",
    });
    expect(mocks.updateRepair).toHaveBeenCalledWith("tenant", "repair-1", "CONFIRM", form, "fr-CA");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/[locale]/tenant/repairs/[id]", "page");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/[locale]/tenant/repairs", "page");
  });

  it("does not revalidate after a refused update", async () => {
    const refused: RepairFormState = { status: "refused" };
    mocks.updateRepair.mockResolvedValue(refused);

    await expect(
      updateRepairAction("landlord", "repair-1", "COMPLETE", { status: "idle" }, new FormData()),
    ).resolves.toEqual(refused);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
