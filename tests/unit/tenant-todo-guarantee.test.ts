import { createElement, type ReactNode } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TenantLeaseCard } from "@/features/leases/components/tenant-lease-card";
import { TenantNoticesToAnswer } from "@/features/leases/components/tenant-notices-to-answer";
import { type TenantLease, tenantLeasePageSchema } from "@/features/leases/schemas/leases.schema";
import { type TenantNotice, tenantNoticesToAnswerSchema } from "@/features/leases/schemas/renewal-notices.schema";

import leasesEn from "../../messages/en-CA/leases.json";
import leasesFr from "../../messages/fr-CA/leases.json";

const catalogues = { fr: leasesFr, en: leasesEn };
let language: keyof typeof catalogues = "fr";
const lookup = (namespace: string | undefined, key: string, values?: Record<string, string>) => {
  const path = [...(namespace ? namespace.split(".").slice(1) : []), ...key.split(".")];
  const text = path.reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], catalogues[language]);
  return String(text).replace(/\{(\w+)\}/g, (_, name: string) => values?.[name] ?? `{${name}}`);
};
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace?: string) => (key: string, values?: Record<string, string>) =>
    lookup(namespace, key, values),
  getLocale: async () => (language === "fr" ? "fr-CA" : "en-CA"),
  getFormatter: async () => ({
    number: (value: number) => `${value.toFixed(2)} $`,
    dateTime: (value: Date) => value.toISOString().slice(0, 10),
    list: (items: string[]) => items.join(" et "),
  }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, className, children }: { href: string; className?: string; children: ReactNode }) =>
    createElement("a", { href, className }, children),
}));

const LEASE = "0197a000-0000-7000-8000-0000000000c1";
async function markup(notices: TenantNotice[]): Promise<string> {
  const element = await TenantNoticesToAnswer({ leaseId: LEASE, notices });
  if (!element) throw new Error("nothing rendered");
  return renderToStaticMarkup(element);
}
const notice = (over: Partial<TenantNotice>): TenantNotice => ({
  id: "0197a000-0000-7000-8000-0000000000d1",
  number: "AV-2027-0001",
  leaseId: LEASE,
  landlordName: "Gestion Exemple",
  unitAddress: "1 rue Test",
  renewalEffectiveDate: "2027-07-01",
  currentRentCents: 150000,
  newRentCents: 155000,
  increaseCents: 5000,
  documentId: "0197a000-0000-7000-8000-0000000000e1",
  receiptConfirmed: true,
  replyDeadline: "2027-02-16",
  ...over,
});

describe('FR-TEN-01 AC-5: a notice of modification to answer comes first in "À faire"', () => {
  it("lists each notice with the proposed rent, its date, the deadline and a link to answer it", async () => {
    language = "fr";
    const html = await markup([
      notice({}),
      notice({ id: "0197a000-0000-7000-8000-0000000000d2", replyDeadline: null }),
    ]);
    expect(html).toContain("Avis de modification à répondre");
    expect(html).toContain("Avis AV-2027-0001");
    expect(html).toContain("Loyer proposé : 1550.00 $, en vigueur le 2027-07-01");
    expect(html).toContain("Répondre au plus tard le 2027-02-16");
    expect(html).toContain("Ouvrez l&#x27;avis pour en confirmer la réception");
    expect(html).toContain(`href="/tenant/${LEASE}/notices/0197a000-0000-7000-8000-0000000000d1"`);
    expect(html.match(/Ouvrir l&#x27;avis</g)).toHaveLength(2);
  });

  it("shows nothing when there is nothing to answer, and reads the BFF list", async () => {
    expect(await TenantNoticesToAnswer({ leaseId: LEASE, notices: [] })).toBeNull();
    expect(tenantNoticesToAnswerSchema.parse({ items: [notice({})] }).items).toHaveLength(1);
  });

  it("says it in English too", async () => {
    language = "en";
    const html = await markup([notice({})]);
    expect(html).toContain("Notices of modification to answer");
    expect(html).toContain("Answer by 2027-02-16");
  });
});

describe("FR-LEASE-05 AC-7: a guarantor sees whom they guarantee and the guarantee, nothing else", () => {
  const guarantor = (guarantee: TenantLease["guarantee"]): TenantLease =>
    tenantLeasePageSchema.parse({
      lease: { leaseId: LEASE, unitId: LEASE, role: "GUARANTOR", status: "ACTIVE", access: "ACTIVE", guarantee },
    }).lease;

  it("names the guaranteed tenants, the scope, the duration and the maximum", async () => {
    language = "fr";
    const html = renderToStaticMarkup(
      await TenantLeaseCard({
        lease: guarantor({
          guaranteedTenants: ["Alex Roy"],
          scope: "RENT_ONLY",
          duration: "INITIAL_TERM",
          maxAmountCents: 300000,
        }),
      }),
    );
    expect(html).toContain("Caution de Alex Roy");
    expect(html).toContain("Loyer seulement · Terme initial");
    expect(html).toContain("Montant maximal : 3000.00 $");
    expect(html).not.toContain("Qui répond du loyer");
    expect(html).not.toContain("Votre part du loyer");
  });

  it("covers every tenant when the guarantee names none, and has no maximum unless set", async () => {
    language = "en";
    const html = renderToStaticMarkup(
      await TenantLeaseCard({
        lease: guarantor({ guaranteedTenants: [], scope: "ALL_OBLIGATIONS", duration: "INITIAL_TERM_AND_RENEWALS" }),
      }),
    );
    expect(html).toContain("Guarantor of all tenants");
    expect(html).toContain("All obligations · Initial term and renewals");
    expect(html).not.toContain("Maximum amount");
  });

  it("shows no guarantee block to anyone else", async () => {
    language = "fr";
    const html = renderToStaticMarkup(await TenantLeaseCard({ lease: guarantor(null) }));
    expect(html).not.toContain("tenant-guarantee");
  });
});
