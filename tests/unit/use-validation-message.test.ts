import { describe, expect, it, vi } from "vitest";

const translator = Object.assign((key: string) => `translated:${key}`, {
  has: (key: string) => key === "required" || key === "email",
});
vi.mock("next-intl", () => ({ useTranslations: () => translator }));

import { useValidationMessage } from "@/features/auth/components/use-validation-message";

describe("validation message mapping", () => {
  it("returns no message for an absent issue and translates known or fallback keys", () => {
    const message = useValidationMessage();

    expect(message()).toBeUndefined();
    expect(message({ message: "email" })).toBe("translated:email");
    expect(message({ message: "unknown.validation.key" })).toBe("translated:required");
  });
});
