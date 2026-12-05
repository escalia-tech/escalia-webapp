import { describe, expect, it } from "vitest";

import { type RuleWords, ruleValue } from "@/features/rules/schemas/rule-value";

const say: RuleWords = (key, values) => (values ? `${key}(${JSON.stringify(values)})` : key);
const read = (value: unknown) => ruleValue(value, say, "fr-CA");

describe("ruleValue", () => {
  it("says yes or no", () => {
    expect(read(true)).toBe("yes");
    expect(read(false)).toBe("no");
  });

  it("formats numbers for the locale", () => {
    expect(read(1500)).toBe(new Intl.NumberFormat("fr-CA").format(1500));
  });

  it("turns durations and month ranges into words", () => {
    expect(read({ amount: 10, unit: "DAYS", ifEndsOnNonBusinessDay: "NONE" })).toBe('DAYS({"count":10})');
    expect(read({ amount: 3, unit: "MONTHS" })).toBe('MONTHS({"count":3})');
    expect(read({ amount: 24, unit: "HOURS" })).toBe('HOURS({"count":24})');
    expect(read({ minMonths: 1, maxMonths: 2 })).toBe('months({"min":"1","max":"2"})');
  });

  it("reads hours, lists and codes", () => {
    expect(read(["09:00", "21:00"])).toBe('between({"from":"09:00","to":"21:00"})');
    expect(read(["sin", "card_number"])).toBe("sin, card_number");
    expect(read("DAY_AFTER_DUE_DATE")).toBe("day after due date");
    expect(read("fr")).toBe("fr");
    expect(read("09:00")).toBe("09:00");
  });

  it("spells out other records and gives a dash for nothing", () => {
    expect(read({ amount: 2, unit: "WEEKS" })).toBe("amount : 2 · unit : weeks");
    expect(read(null)).toBe("—");
  });
});
