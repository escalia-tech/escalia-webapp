import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InvitationAttribution } from "@/features/leases/components/invitation-attribution";

import leasesEn from "../../messages/en-CA/leases.json";
import leasesFr from "../../messages/fr-CA/leases.json";

function render(
  locale: "en-CA" | "fr-CA",
  messages: typeof leasesEn,
  landlordName?: string | null,
  city?: string | null,
) {
  return renderToStaticMarkup(
    jsx(IntlProvider, {
      locale,
      timeZone: "UTC",
      messages: { leases: messages },
      children: jsx(InvitationAttribution, { landlordName, city }),
    }),
  );
}

describe("invitation identity details", () => {
  it.each([
    [
      "en-CA",
      leasesEn,
      "Morgan Landlord",
      "Montréal",
      "Morgan Landlord invited you to join your rental home in Montréal.",
    ],
    [
      "fr-CA",
      leasesFr,
      "Morgan Landlord",
      "Montréal",
      "Morgan Landlord vous invite à rejoindre votre logement à Montréal.",
    ],
  ] as const)("shows both available details in %s", (locale, messages, landlord, city, expected) => {
    expect(render(locale, messages, landlord, city)).toContain(expected);
  });

  it("shows the landlord when the city is unavailable", () => {
    const html = render("en-CA", leasesEn, "Morgan Landlord");

    expect(html).toContain("Invitation from Morgan Landlord.");
    expect(html).not.toContain("in .");
  });

  it("shows the city when the landlord is unavailable", () => {
    expect(render("en-CA", leasesEn, null, "Montréal")).toContain("This invitation is for a rental home in Montréal.");
  });

  it("omits the attribution when neither detail is available", () => {
    expect(render("en-CA", leasesEn)).toBe("");
  });

  it("treats blank strings as unavailable details", () => {
    expect(render("en-CA", leasesEn, "  ", " ")).toBe("");
  });
});
