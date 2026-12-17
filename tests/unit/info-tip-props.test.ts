import type { ComponentProps } from "react";

import { describe, expect, expectTypeOf, it } from "vitest";

import type { InfoTip } from "@/components/ui/info-tip";
import type { HelpKey } from "@/lib/help-keys";

type Props = ComponentProps<typeof InfoTip>;

/** Checked by `tsc --noEmit` (npm run typecheck): a broken expectation fails the build, not only this run. */
describe("FR-UI-01 AC-5: an info bubble takes a help key, never free text", () => {
  it("types the help prop as a catalogue key", () => {
    expectTypeOf<Props["help"]>().toEqualTypeOf<HelpKey>();
    expectTypeOf<string>().not.toExtend<Props["help"]>();
    expectTypeOf<Props>().not.toHaveProperty("text");
    expectTypeOf<Props>().not.toHaveProperty("children");
  });

  it("refuses a sentence where a key is expected", () => {
    const props = {
      // @ts-expect-error FR-UI-01 BR-3: free text cannot be passed as the help of a bubble.
      help: "Le loyer le plus bas payé au cours des 12 derniers mois",
      term: "Section G",
    } satisfies Props;
    expect(props.term).toBe("Section G");
  });
});
