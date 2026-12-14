export type AnnexKindSelection = "OTHER" | "GUARANTEE";

/** A successful form reset returns the next annex to the safe default; a refusal keeps the user's choice. */
export function annexKindAfterOutcome(current: AnnexKindSelection, added: boolean): AnnexKindSelection {
  return added ? "OTHER" : current;
}
