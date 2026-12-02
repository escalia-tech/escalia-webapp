import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

type Tree = { [key: string]: string | Tree };

const load = (locale: string): Tree =>
  JSON.parse(readFileSync(join(process.cwd(), "messages", locale, "help.json"), "utf8"));

function leaves(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [nested, text] of leaves(value, path)) out.set(nested, text);
  }
  return out;
}

describe("help glossary (FR-UI-01)", () => {
  const fr = leaves((load("fr-CA").terms as Tree) ?? {});
  const en = leaves((load("en-CA").terms as Tree) ?? {});

  it("BR-3 / AC-4: every key exists in both languages", () => {
    expect([...fr.keys()].sort()).toEqual([...en.keys()].sort());
    expect(fr.size).toBeGreaterThan(0);
  });

  it("BR-3: every text is at most 280 characters and not empty", () => {
    for (const [key, text] of [...fr, ...en]) {
      expect(text.trim().length, key).toBeGreaterThan(0);
      expect(text.length, key).toBeLessThanOrEqual(280);
    }
  });

  it("BR-2: the accessible name carries the term", () => {
    expect(load("fr-CA").moreInfo).toContain("{term}");
    expect(load("en-CA").moreInfo).toContain("{term}");
  });
});
