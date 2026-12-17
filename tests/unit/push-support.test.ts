import { describe, expect, it, vi } from "vitest";

import { shouldProbePush } from "@/features/notifications/lib/push-support";

describe("push capability detection", () => {
  it("does not inspect browser push APIs when the deployment has no VAPID key", () => {
    const inspectBrowser = vi.fn(() => true);

    expect(shouldProbePush(undefined, inspectBrowser)).toBe(false);
    expect(shouldProbePush(null, inspectBrowser)).toBe(false);
    expect(inspectBrowser).not.toHaveBeenCalled();
  });

  it("checks browser support when a VAPID key is configured", () => {
    const inspectBrowser = vi.fn(() => true);

    expect(shouldProbePush("test-public-key", inspectBrowser)).toBe(true);
    expect(inspectBrowser).toHaveBeenCalledOnce();
  });
});
