import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getLocale: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  createRepair: vi.fn(),
  findRepairSuggestion: vi.fn(),
  updateRepair: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next-intl/server", () => ({ getLocale: mocks.getLocale }));
vi.mock("@/i18n/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/features/repairs/server/repairs.service", () => ({
  createRepair: mocks.createRepair,
  findRepairSuggestion: mocks.findRepairSuggestion,
  updateRepair: mocks.updateRepair,
}));

import type { RepairFormState } from "@/features/repairs/server/repairs.actions";
import {
  createRepairAction,
  findRepairSuggestionAction,
  updateRepairAction,
} from "@/features/repairs/server/repairs.actions";

describe("repair server actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getLocale.mockResolvedValue("fr-CA");
  });

  it("passes the locale to the suggestion lookup without redirecting or revalidating", async () => {
    const query = { category: "PLUMBING", unitId: "00000000-0000-4000-8000-000000000002" };
    const suggestion = { id: "00000000-0000-4000-8000-000000000001", reference: "RP-00001" };
    mocks.findRepairSuggestion.mockResolvedValue(suggestion);

    await expect(findRepairSuggestionAction(query)).resolves.toEqual(suggestion);
    expect(mocks.findRepairSuggestion).toHaveBeenCalledWith(query, "fr-CA");
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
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
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/tenant/repairs", "page");
    expect(mocks.redirect).toHaveBeenCalledWith({ href: "/tenant/repairs/repair-1", locale: expectedLocale });
  });

  it("revalidates the tenant detail and list after a successful update", async () => {
    const form = new FormData();
    mocks.updateRepair.mockResolvedValue({ status: "done", id: "repair-1" });

    await expect(updateRepairAction("tenant", "repair-1", "CONFIRM", { status: "idle" }, form)).resolves.toEqual({
      status: "done",
    });
    expect(mocks.updateRepair).toHaveBeenCalledWith("tenant", "repair-1", "CONFIRM", form, "fr-CA");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/[locale]/(app)/tenant/repairs/[id]", "page");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/[locale]/(app)/tenant/repairs", "page");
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
