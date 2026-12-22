import { type ComponentProps, createElement } from "react";

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AddContractForm, EditContractForm } from "@/features/contracts/components/contract-forms";
import {
  ContractsManager,
  canOpenContractor,
  contractsPanelReducer,
} from "@/features/contracts/components/contracts-manager";
import type { ServiceContract } from "@/features/contracts/schemas/contracts.schema";

import common from "../../messages/en-CA/common.json";
import englishContracts from "../../messages/en-CA/contracts.json";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/contracts/server/contracts.actions", () => ({
  addContractAction: vi.fn(),
  addContractorAction: vi.fn(),
  endContractAction: vi.fn(),
  updateContractAction: vi.fn(),
}));

const messages = { common, contracts: englishContracts };
const contract: ServiceContract = {
  id: "contract-1",
  contractorId: null,
  contractorName: null,
  category: "INSURANCE",
  label: "Building insurance",
  requiredByText: "Règlement municipal 2020-12",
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

function render(contracts: ServiceContract[], lookupsAvailable = true) {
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
        lookupsAvailable,
        locale: "en-CA",
      }),
    ),
  );
}

function renderForm(element: React.ReactNode) {
  const props = {
    locale: "en-CA",
    timeZone: "America/Toronto",
    messages,
  } as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, props, element));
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
    expect(html).toContain("Required by: Règlement municipal 2020-12");
    expect(html).not.toContain("required by law");
    expect(html).toContain('aria-label="Recurring contracts for this building"');
    expect(html).toContain(">Edit</button>");
    expect(html).toContain(">End contract</button>");
    expect(html.indexOf("Contract") < html.indexOf("Actions")).toBe(true);
    expect(html.indexOf("Actions") < html.indexOf("Status")).toBe(true);
    expect(html).not.toContain('aria-label="Edit the contract"');
    expect(html).not.toContain('aria-label="End the contract"');
    expect(html).not.toContain('aria-label="Add a contract"');
  });

  it("FR-PORT-06 AC-8: shows the landlord's required-by note verbatim without a legal-rule badge", () => {
    const html = render([contract]);

    expect(html).toContain("Required by: Règlement municipal 2020-12");
    expect(html).not.toContain("required by law");
    expect(html).not.toContain("Legal requirement");
  });

  it("keeps the contract list and ending action available when lookup data is unavailable", () => {
    const html = render([contract], false);

    expect(html).toContain("Building insurance");
    expect(html).toContain(">End contract</button>");
    expect(html).not.toContain(">Edit</button>");
    expect(html).not.toContain(">Add a contract</button>");
    expect(html).not.toContain(">Add a contractor</button>");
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

  it("does not let the contractor shortcut replace an in-progress contract form", () => {
    const idle = { kind: "idle" } as const;
    const adding = contractsPanelReducer(idle, { type: "open-add" });
    const editing = contractsPanelReducer(idle, { type: "open-edit", contractId: contract.id });

    expect(canOpenContractor(idle, true)).toBe(true);
    expect(canOpenContractor(adding, true)).toBe(false);
    expect(canOpenContractor(editing, true)).toBe(false);
    expect(canOpenContractor(idle, false)).toBe(false);
  });

  it("marks contractors as required for non-insurance contracts and explains the insurance exception", () => {
    const insurance = renderForm(
      createElement(AddContractForm, {
        buildingId: "building-1",
        contractors: [],
        others: [],
        onCancel: vi.fn(),
        onSaved: vi.fn(),
      }),
    );
    const snow = renderForm(
      createElement(EditContractForm, {
        contract: { ...contract, category: "SNOW_REMOVAL", contractorId: null },
        contractors: [],
        buildings: [{ id: "building-1", name: "Maple House" }],
        onCancel: vi.fn(),
        onSaved: vi.fn(),
      }),
    );
    expect(insurance).toContain("For insurance, you can enter the insurer");
    expect(insurance).toContain("(optional)");
    expect(snow).toContain('aria-required="true"');
    expect(snow).toContain(">Contractor</label>");
    expect(snow).toContain('name="requiredByText"');
    expect(snow).not.toContain("Contractor<span");
  });
});
