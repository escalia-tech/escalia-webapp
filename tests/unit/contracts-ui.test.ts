import { type ComponentProps, createElement } from "react";

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ContractsManager, contractsPanelReducer } from "@/features/contracts/components/contracts-manager";
import type { ServiceContract } from "@/features/contracts/schemas/contracts.schema";

import englishContracts from "../../messages/en-CA/contracts.json";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const messages = { contracts: englishContracts };
const contract: ServiceContract = {
  id: "contract-1",
  contractorId: null,
  contractorName: null,
  category: "INSURANCE",
  label: "Building insurance",
  startsOn: "2026-01-01",
  endsOn: null,
  renewalKind: "NONE",
  renewalMonths: null,
  noticeDays: null,
  amountCents: 120000,
  billingPeriod: "YEARLY",
  taxesIncluded: true,
  state: "ACTIVE",
  currentTermEndsOn: null,
  noticeDeadline: null,
  monthlyCents: 10000,
  buildings: [{ buildingId: "building-1", shareBp: 10000, monthlyCents: 10000 }],
};

function render(contracts: ServiceContract[]) {
  const props = {
    locale: "en-CA",
    timeZone: "America/Toronto",
    messages,
  } as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      props,
      createElement(ContractsManager, {
        buildingId: "building-1",
        contracts,
        contractors: [],
        buildings: [{ id: "building-1", name: "Maple House" }],
        locale: "en-CA",
      }),
    ),
  );
}

describe("recurring contracts interaction", () => {
  it("shows a centered empty state and add action without mounting either form", () => {
    const html = render([]);

    expect(html).toContain("No recurring contract for this building yet.");
    expect(html).toContain("Keep recurring building costs and service terms together");
    expect(html).toContain("Add a contract");
    expect(html).not.toContain('aria-label="Edit the contract"');
    expect(html).not.toContain('aria-label="Add a contract"');
    expect(html).not.toContain('aria-label="Add a contractor"');
    expect(html).not.toContain("<table");
  });

  it("shows contracts in a table with row actions and no forms open initially", () => {
    const html = render([contract]);

    expect(html).toContain("<table");
    expect(html).toContain("Building insurance");
    expect(html).toContain('aria-label="Recurring contracts for this building"');
    expect(html).toContain(">Edit</button>");
    expect(html).toContain(">End contract</button>");
    expect(html.indexOf("Contract") < html.indexOf("Actions")).toBe(true);
    expect(html.indexOf("Actions") < html.indexOf("Status")).toBe(true);
    expect(html).not.toContain('aria-label="Edit the contract"');
    expect(html).not.toContain('aria-label="End the contract"');
    expect(html).not.toContain('aria-label="Add a contract"');
  });

  it("keeps add, edit, end and contractor forms mutually exclusive and closes after save", () => {
    const idle = { kind: "idle" } as const;
    const adding = contractsPanelReducer(idle, { type: "open-add" });
    expect(adding).toEqual({ kind: "add" });

    const editing = contractsPanelReducer(adding, { type: "open-edit", contractId: contract.id });
    expect(editing).toEqual({ kind: "edit", contractId: contract.id });
    expect(contractsPanelReducer(editing, { type: "open-end", contractId: contract.id })).toEqual({
      kind: "end",
      contractId: contract.id,
    });
    expect(contractsPanelReducer(editing, { type: "open-contractor" })).toEqual({ kind: "contractor" });
    expect(contractsPanelReducer(editing, { type: "saved" })).toEqual(idle);
    expect(contractsPanelReducer(editing, { type: "close" })).toEqual(idle);
  });
});
