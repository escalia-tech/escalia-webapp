import type help from "../../messages/fr-CA/help.json";

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** Every help text the glossary holds, as `<area>.<term>`: the only thing an InfoTip accepts (FR-UI-01 BR-3). */
export type HelpKey = Leaves<(typeof help)["terms"]>;
