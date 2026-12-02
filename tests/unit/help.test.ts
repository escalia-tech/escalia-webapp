import { describe, expect, expectTypeOf, it } from "vitest";

import { HELP_TEXT_MAX, type HelpKey, helpMessages } from "@/components/help/help-key";
import { locales } from "@/i18n/routing";

import { readFileSync } from "node:fs";
import { join } from "node:path";

type Entry = { term: string; text: string };
type Glossary = Record<string, Record<string, Entry>>;

const load = (locale: string) =>
  JSON.parse(readFileSync(join(process.cwd(), "messages", locale, "help.json"), "utf8")) as Glossary & {
    tip: { open: string };
  };

describe("help glossary (FR-UI-01)", () => {
  it("BR-3: every term has a name and a text of at most 280 characters, in every locale", () => {
    for (const locale of locales) {
      const { tip, ...glossary } = load(locale);
      expect(tip.open).toContain("{term}");
      for (const [area, terms] of Object.entries(glossary)) {
        for (const [term, entry] of Object.entries(terms)) {
          expect(entry.term.trim(), `${locale} ${area}.${term}`).not.toBe("");
          expect(entry.text.length, `${locale} ${area}.${term}`).toBeLessThanOrEqual(HELP_TEXT_MAX);
        }
      }
    }
  });

  it("BR-4: a legal text ends with its source, in both languages", () => {
    for (const locale of locales) {
      const lease = load(locale).lease as Record<string, Entry>;
      for (const key of ["clauseG", "clauseF", "solidarity"]) {
        expect(lease[key]?.text).toMatch(/C\.C?\.?c?\.?Q\., art\. \d+$/i);
      }
    }
  });

  it("maps a key to the name and text messages", () => {
    expect(helpMessages("lease.clauseG")).toEqual({ term: "lease.clauseG.term", text: "lease.clauseG.text" });
  });

  it("AC-5: only a glossary key is accepted, never free text", () => {
    expectTypeOf<"lease.clauseG">().toExtend<HelpKey>();
    expectTypeOf<"Une explication libre">().not.toExtend<HelpKey>();
    expectTypeOf<"tip.open">().not.toExtend<HelpKey>();
  });
});
