import enCA from "../../../messages/en-CA/errors.json";
import frCA from "../../../messages/fr-CA/errors.json";

/**
 * The words of a core refusal come from the webapp's own catalogue (`messages/<locale>/errors.json`), found by the
 * problem's stable `code` (for example `ledger.idempotency.conflict`). A code the catalogue does not hold yet, or one
 * whose sentence carries values, keeps the core's `detail`, which the BFF asked for in the same language.
 */
type Catalogue = { [segment: string]: string | Catalogue };

const CATALOGUES: Record<string, Catalogue> = { "fr-CA": frCA, "en-CA": enCA };

function find(catalogue: Catalogue, code: string): string | undefined {
  let node: string | Catalogue | undefined = catalogue;
  for (const segment of code.split(".")) {
    if (typeof node !== "object" || !Object.hasOwn(node, segment)) return undefined;
    node = node[segment];
  }
  return typeof node === "string" ? node : undefined;
}

/** The sentence to show for a refusal, in the page language; French when the language is not one of ours. */
export function refusalText(code: string | undefined, detail: string | undefined, language: string) {
  const catalogue = CATALOGUES[language] ?? frCA;
  return (code === undefined ? undefined : find(catalogue, code)) ?? detail;
}
