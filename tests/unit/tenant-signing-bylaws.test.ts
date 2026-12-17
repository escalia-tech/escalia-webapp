import { createElement, type ReactNode } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TenantSigning } from "@/features/leases/components/tenant-signing";
import { bylawsUnacknowledged, type TenantAnnex } from "@/features/leases/schemas/bylaws.schema";
import type { TenantSigning as View } from "@/features/leases/schemas/signing.schema";

import leasesEn from "../../messages/en-CA/leases.json";
import leasesFr from "../../messages/fr-CA/leases.json";

const catalogues = { fr: leasesFr, en: leasesEn };
let language: keyof typeof catalogues = "fr";
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) =>
    key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], catalogues[language]),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, className, children }: { href: string; className?: string; children: ReactNode }) =>
    createElement("a", { href, className }, children),
}));

const view: View = {
  requestId: "0197a000-0000-7000-8000-0000000000a1",
  state: "OPEN",
  myState: "INVITED",
  signers: [],
};
const annex = (over: Partial<TenantAnnex>): TenantAnnex => ({
  id: "0197a000-0000-7000-8000-0000000000b1",
  kind: "BYLAWS",
  title: "Règlement",
  acknowledged: false,
  canAcknowledge: true,
  ...over,
});

async function render(bylawsPending: boolean) {
  return renderToStaticMarkup(await TenantSigning({ view, bylawsPending }));
}

describe("FR-LEASE-03 AC-3: by-laws before signing", () => {
  it("disables signing with the exact French wording while the by-laws are not acknowledged", async () => {
    language = "fr";
    const html = await render(true);
    expect(html).toContain("Lisez le règlement de l&#x27;immeuble avant de signer.");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Signer le bail<\/button>/);
    expect(html).not.toContain("<a ");
  });

  it("says the same in English", async () => {
    language = "en";
    expect(await render(true)).toContain("Read the building&#x27;s by-laws before signing.");
  });

  it("offers the signing link once the by-laws are acknowledged", async () => {
    language = "fr";
    const html = await render(false);
    expect(html).not.toContain("Lisez le règlement");
    expect(html).toContain("<a ");
    expect(html).not.toContain('disabled=""');
  });

  it("counts only by-laws this party still has to acknowledge", () => {
    expect(bylawsUnacknowledged(undefined)).toBe(false);
    expect(bylawsUnacknowledged([annex({})])).toBe(true);
    expect(bylawsUnacknowledged([annex({ acknowledged: true })])).toBe(false);
    expect(bylawsUnacknowledged([annex({ canAcknowledge: false })])).toBe(false);
    expect(bylawsUnacknowledged([annex({ kind: "GUARANTEE" })])).toBe(false);
  });
});
