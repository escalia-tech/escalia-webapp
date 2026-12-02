import type help from "../../../messages/fr-CA/help.json";

type Glossary = Omit<typeof help, "tip">;

/** A term of the help glossary, `area.term` (FR-UI-01 BR-3): the only thing an InfoTip accepts, never free text. */
export type HelpKey = {
  [Area in keyof Glossary & string]: `${Area}.${keyof Glossary[Area] & string}`;
}[keyof Glossary & string];

/** FR-UI-01 BR-3: a help text is short, 280 characters at most (C6). */
export const HELP_TEXT_MAX = 280;

/** The i18n keys of a term's name and text under the `help` namespace. */
export function helpMessages(key: HelpKey): { term: `${HelpKey}.term`; text: `${HelpKey}.text` } {
  return { term: `${key}.term`, text: `${key}.text` };
}
