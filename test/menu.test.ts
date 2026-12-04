import type { Allergen, Menu } from "@laudrohq/contracts";
import { describe, expect, it } from "vitest";
import { formatMoney } from "../src/format";
import { menuAllergens, menuHeadings, priceLabel, soldOutUntilLabel } from "../src/menu";

describe("priceLabel", () => {
  it.each([
    ["et", { cents: 850, currency: "EUR" }],
    ["en", { cents: 1200, currency: "EUR" }],
  ] as const)("formats %s", (lang, money) => {
    expect(priceLabel(money, lang)).toBe(formatMoney(money, lang));
  });
  it.each([[null], [undefined]])("is null for %s", (v) => {
    expect(priceLabel(v, "et")).toBeNull();
  });
});

describe("soldOutUntilLabel", () => {
  it("is null without a date", () => {
    expect(soldOutUntilLabel(null, "et")).toBeNull();
  });
  it("says the item is back on that date", () => {
    expect(soldOutUntilLabel("2026-11-16", "en")).toBe(" until 16 November");
    expect(soldOutUntilLabel("2026-11-16", "et")).toBe(" (taas saadaval 16. november)");
  });
});

describe("menuHeadings", () => {
  it.each([
    [1, undefined, 2, false, 2],
    [2, undefined, 2, true, 3],
    [1, true, 2, true, 3],
    [3, false, 3, false, 3],
    [2, undefined, 3, true, 4],
  ] as const)("menus=%s override=%s level=%s", (count, show, level, names, section) => {
    expect(menuHeadings(count, show, level)).toEqual({ showNames: names, sectionLevel: section });
  });
});

describe("menuAllergens", () => {
  it("flattens the allergens of every item in every section", () => {
    const al = (code: Allergen["code"]): Allergen => ({
      code,
      name: "",
      icon: null,
      state: "contains",
    });
    const item = (allergens: Allergen[]) => ({ allergens });
    const menu = {
      sections: [
        { items: [item([al("fish")]), item([al("milk"), al("eggs")])] },
        { items: [item([])] },
        { items: [item([al("fish")])] },
      ],
    } as unknown as Menu;
    expect(menuAllergens(menu).map((x) => x.code)).toEqual(["fish", "milk", "eggs", "fish"]);
  });
});
