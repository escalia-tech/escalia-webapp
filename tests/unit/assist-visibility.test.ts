import { describe, expect, it } from "vitest";

import { assistHidden } from "@/features/assist/assist-visibility";

describe("assistHidden", () => {
  it.each(["/sign", "/sign/abc", "/verify", "/l/rue-saint-denis", "/login", "/register", "/reset-password/x"])(
    "hides the help button on %s",
    (path) => expect(assistHidden(path)).toBe(true),
  );

  it.each(["/dashboard", "/leases/1", "/signatures", "/loginx", "/listings", "/listings/2"])("shows it on %s", (path) =>
    expect(assistHidden(path)).toBe(false),
  );
});
