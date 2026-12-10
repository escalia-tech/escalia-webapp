import { beforeEach, describe, expect, it, vi } from "vitest";

// Every action here is the same thin wrapper: read the locale, call its service, refresh the page on success.
const mocks = vi.hoisted(() => ({ getLocale: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next-intl/server", () => ({ getLocale: mocks.getLocale }));
vi.mock("@/features/applications/server/applications.service");
vi.mock("@/features/arrears/server/arrears.service");
vi.mock("@/features/contracts/server/contracts.service");
vi.mock("@/features/preventive/server/preventive.service");
vi.mock("@/features/leases/server/schedule.service");

import * as applicationActions from "@/features/applications/server/applications.actions";
import * as applications from "@/features/applications/server/applications.service";
import * as arrearsActions from "@/features/arrears/server/arrears.actions";
import * as arrears from "@/features/arrears/server/arrears.service";
import * as contractActions from "@/features/contracts/server/contracts.actions";
import * as contracts from "@/features/contracts/server/contracts.service";
import * as scheduleActions from "@/features/leases/server/schedule.actions";
import * as schedule from "@/features/leases/server/schedule.service";
import * as preventiveActions from "@/features/preventive/server/preventive.actions";
import * as preventive from "@/features/preventive/server/preventive.service";

type Module = Record<string, unknown>;

const pairs: [string, Module, Module][] = [
  ["applications", applicationActions, applications],
  ["arrears", arrearsActions, arrears],
  ["contracts", contractActions, contracts],
  ["schedule", scheduleActions, schedule],
  ["preventive", preventiveActions, preventive],
];

function answer(services: Module, outcome: unknown) {
  for (const value of Object.values(services)) {
    if (vi.isMockFunction(value)) value.mockResolvedValue(outcome);
  }
}

async function callAll(actions: Module) {
  const results: unknown[] = [];
  for (const value of Object.values(actions)) {
    if (typeof value === "function") results.push(await value("a", "b", "c", "d", "e"));
  }
  return results;
}

describe.each(pairs)("%s actions", (_name, actions, services) => {
  beforeEach(() => {
    mocks.getLocale.mockResolvedValue("fr-CA");
  });

  it("pass the locale to their service and refresh the page only after a success", async () => {
    answer(services, { status: "done" });
    const done = await callAll(actions);
    expect(done.length).toBeGreaterThan(0);
    const called = Object.values(services).filter((one) => vi.isMockFunction(one) && one.mock.calls.length > 0);
    expect(called.length).toBeGreaterThan(0);
    for (const one of called) {
      if (vi.isMockFunction(one)) expect(one.mock.calls[0]).toContain("fr-CA");
    }

    mocks.revalidatePath.mockClear();
    answer(services, { status: "refused", code: "x" });
    await callAll(actions);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
