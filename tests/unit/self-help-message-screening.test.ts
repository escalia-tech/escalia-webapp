import { describe, expect, it } from "vitest";

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const roots = ["messages/fr-CA", "messages/en-CA"];
const forbiddenPhrases = [
  "changer la serrure",
  "changer les serrures",
  "barrer la porte",
  "couper le chauffage",
  "couper l'electricite",
  "couper l'eau",
  "sortir vos affaires",
  "saisir vos meubles",
  "entrer sans avis",
  "appeler votre employeur",
  "contacter votre famille",
  "vous allez le regretter",
  "on va vous mettre dehors",
  "change the locks",
  "lock you out",
  "cut off the heat",
  "cut off the electricity",
  "cut off the water",
  "throw your belongings out",
  "seize your furniture",
  "enter without notice",
  "contact your employer",
  "contact your family about debt",
  "you will regret",
  "publish your name",
];

function messageFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return messageFiles(path);
    return entry.isFile() && entry.name.endsWith(".json") ? [path] : [];
  });
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const forbiddenPattern = new RegExp(
  forbiddenPhrases.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
);

function messageStrings(value: unknown, path = ""): Array<{ path: string; value: string }> {
  if (typeof value === "string") return [{ path, value }];
  if (Array.isArray(value)) return value.flatMap((item, index) => messageStrings(item, `${path}[${index}]`));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => messageStrings(item, path ? `${path}.${key}` : key));
}

describe("FR-ARR-06: webapp message bundles do not suggest unlawful self-help", () => {
  it("scans all French and English message strings for prohibited threats and tactics", () => {
    const files = roots.flatMap((root) => messageFiles(root));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content: unknown = JSON.parse(readFileSync(file, "utf8"));
      for (const message of messageStrings(content)) {
        if (message.path.toLowerCase() === "selfhelp.why") continue;
        const normalized = normalize(message.value);
        expect(
          normalized.match(forbiddenPattern),
          `${file}#${message.path} contains prohibited self-help language`,
        ).toBeNull();
      }
    }
  });
});
