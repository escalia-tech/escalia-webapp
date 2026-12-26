import { describe, expect, it } from "vitest";

import { CAPABILITY_FLAGS } from "@/config/capabilities";

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * ADR-0015 point 8: the webapp reads yes/no flags and never handles a permission. Each flag names one permission of
 * Tisseria's catalogue ("canReadLeases" is the permission to read leases), so the permission's own spelling is
 * rebuilt here from the flag, never written, and no file may contain it.
 */
function permissionOf(flag: string): string {
  const words = (flag.slice(3).match(/[A-Z][a-z]*/g) ?? []).map((word) => word.toLowerCase());
  return [...words.slice(1), ...words.slice(0, 1)].join("-");
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const TEXT = /\.(ts|tsx|js|mjs|json|md|css)$/;

describe("ADR-0015: no permission written as text", () => {
  it("rebuilds the permission each flag stands for", () => {
    expect(permissionOf("canReadLeases")).toBe(["leases", "read"].join("-"));
    expect(permissionOf("canManageOrganizationConsents")).toBe(["organization", "consents", "manage"].join("-"));
  });

  it("no file of the webapp contains a permission", () => {
    const written = new RegExp(`(?<![a-z0-9-])(${CAPABILITY_FLAGS.map(permissionOf).join("|")})(?![a-z0-9-])`);
    const offenders = ["src", "tests", "messages", "docs"]
      .flatMap(filesUnder)
      .filter((file) => TEXT.test(file) && written.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
