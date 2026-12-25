import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NativeSelect } from "@/components/ui/native-select";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const tokens = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const [light = "", dark = ""] = tokens.split(/^\.dark\s*\{/m);

function token(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(block);
  if (!match?.[1]) throw new Error(`token --${name} not found`);
  return match[1].trim();
}

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance([r, g, b]: [number, number, number]): number {
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(one: [number, number, number], other: [number, number, number]): number {
  const [high, low] = [luminance(one), luminance(other)].sort((a, b) => b - a) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** The text of a control drawn at an opacity over its surface. */
function over(text: string, surface: string, opacity: number): [number, number, number] {
  const fg = rgb(text);
  const bg = rgb(surface);
  return [0, 1, 2].map((i) => Math.round(opacity * (fg[i] ?? 0) + (1 - opacity) * (bg[i] ?? 0))) as [
    number,
    number,
    number,
  ];
}

describe("disabled control contrast (WCAG 2.2 AA, FR-ARR-01 reminder settings)", () => {
  const opacity = Number(token(light, "disabled-control-opacity"));

  it.each([
    ["light card", light, "card"],
    ["light page", light, "background"],
    ["dark card", dark, "card"],
    ["dark page", dark, "background"],
  ])("a disabled select keeps its text at 4.5:1 or more on the %s", (_name, block, surface) => {
    const text = token(block, "foreground");
    const ground = token(block, surface);

    expect(contrast(over(text, ground, opacity), rgb(ground))).toBeGreaterThanOrEqual(4.5);
  });

  it("the half opacity it replaces fell below 4.5:1 on a card", () => {
    expect(contrast(over(token(light, "foreground"), "#ffffff", 0.5), rgb("#ffffff"))).toBeLessThan(4.5);
  });

  it("the select fades by the token, not a fixed opacity", () => {
    const html = renderToStaticMarkup(createElement(NativeSelect, { disabled: true, "aria-label": "Ton" }));

    expect(html).toContain("has-[select:disabled]:opacity-(--disabled-control-opacity)");
    expect(html).not.toContain("opacity-50");
  });
});
