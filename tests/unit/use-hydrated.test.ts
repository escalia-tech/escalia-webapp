import { createElement } from "react";

import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { hydration, useHydrated } from "@/hooks/use-hydrated";

function Probe() {
  return createElement("span", null, String(useHydrated()));
}

describe("useHydrated", () => {
  it("is false on the server, so a control stays disabled until the page can handle a click", () => {
    expect(renderToString(createElement(Probe))).toContain("false");
  });

  it("is true in the browser and needs no subscription", () => {
    expect(hydration.client()).toBe(true);
    expect(hydration.server()).toBe(false);
    const unsubscribe = hydration.subscribe();
    expect(unsubscribe()).toBeUndefined();
  });
});
