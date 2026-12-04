import type { Allergen } from "@laudrohq/contracts";
import { describe, expect, it } from "vitest";
import { ALLERGEN_CODES, allergenLetter, allergenName, uniqueAllergens } from "../src/allergens";

const a = (code: Allergen["code"], name = ""): Allergen => ({
  code,
  name,
  icon: null,
  state: "contains",
});

describe("ALLERGEN_CODES", () => {
  it("gives every allergen its own letter", () => {
    const letters = Object.values(ALLERGEN_CODES);
    expect(letters).toHaveLength(14);
    expect(new Set(letters).size).toBe(14);
  });
});

describe("allergenLetter", () => {
  it.each([
    ["default", a("gluten"), undefined, "G"],
    ["override", a("fish"), { fish: "Q" }, "Q"],
    ["override for another code", a("fish"), { milk: "Q" }, "K"],
  ])("%s", (_n, allergen, codes, expected) => {
    expect(allergenLetter(allergen, codes)).toBe(expected);
  });
});

describe("allergenName", () => {
  it.each([
    ["API name wins", a("milk", "piim"), "en", "piim"],
    ["et fallback", a("milk"), "et", "piim"],
    ["en fallback", a("milk"), "en", "Milk"],
  ] as const)("%s", (_n, allergen, lang, expected) => {
    expect(allergenName(allergen, lang).toLowerCase()).toBe(expected.toLowerCase());
  });
});

describe("uniqueAllergens", () => {
  it("keeps the first of each code, in order", () => {
    const first = a("milk", "first");
    const out = uniqueAllergens([a("fish"), first, a("milk", "second"), a("fish")]);
    expect(out.map((x) => x.code)).toEqual(["fish", "milk"]);
    expect(out[1]).toBe(first);
  });
  it("is empty for no allergens", () => {
    expect(uniqueAllergens([])).toEqual([]);
  });
});
