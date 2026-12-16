import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { PreferencesForm } from "@/features/notifications/components/preferences-form";

describe("notification preferences accessibility", () => {
  it("presents locked categories as read-only information, not unlabeled checkbox controls", () => {
    const html = renderToStaticMarkup(
      createElement(PreferencesForm, {
        preferences: {
          categories: [
            { category: "LEGAL", channels: ["EMAIL", "IN_APP"], locked: true },
            { category: "ACCOUNT", channels: ["EMAIL", "IN_APP"], locked: true },
            { category: "URGENT", channels: ["EMAIL", "IN_APP"], locked: true },
            { category: "OPERATIONAL", channels: ["IN_APP"], locked: false },
          ],
          digestFrequency: "DAILY",
          quietHoursEnabled: false,
          emailInvalid: false,
          pushSubscribed: false,
        },
      }),
    );

    const lockedList = html.match(/<ul[^>]*>(.*?)<\/ul>/s)?.[1];
    expect(lockedList).toContain("categories.legal");
    expect(lockedList).toContain("categories.account");
    expect(lockedList).toContain("categories.urgent");
    expect(lockedList).not.toContain("<input");
  });
});
