import { describe, expect, it } from "vitest";
import { budgetToCents, EVENT_KINDS, packagePriceLabel } from "../src/event-request";
import { formatMoney } from "../src/format";
import { dictionary } from "../src/i18n";

describe("EVENT_KINDS", () => {
  it("lists the kinds in form order", () => {
    expect(EVENT_KINDS).toEqual(["company", "birthday", "wedding", "other"]);
  });
});

describe("budgetToCents", () => {
  it.each([
    ["500", 50000],
    ["12,50", 1250],
    ["12.5", 1250],
    ["0", 0],
    [undefined, undefined],
    ["abc", Number.NaN],
  ])("%j", (v, expected) => {
    expect(budgetToCents(v)).toBe(expected);
  });
});

describe("packagePriceLabel", () => {
  const price = { cents: 4500, currency: "EUR" as const };
  it.each([
    ["et", "per_person", `${formatMoney(price, "et")} / in`],
    ["en", "per_person", `${formatMoney(price, "en")} / person`],
    ["et", "total", formatMoney(price, "et")],
  ] as const)("%s %s", (lang, unit, expected) => {
    expect(packagePriceLabel({ price, price_unit: unit }, lang)).toBe(expected);
  });
  it("is empty without a price", () => {
    expect(packagePriceLabel({ price: null, price_unit: "total" }, "et")).toBe("");
  });
  it("reads the unit word from the dictionary", () => {
    expect(dictionary("et").form.perPerson).toBe("/ in");
    expect(dictionary("en").form.perPerson).toBe("/ person");
  });
});
