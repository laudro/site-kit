import type { Allergen, AllergenCode } from "@laudrohq/contracts";
import { dictionary } from "./i18n";
import type { SiteLang } from "./lang";

/**
 * One unique capital letter per allergen. G, L, M and P follow the board legend (gluten, milk,
 * eggs, nuts); the rest are picked so that no two allergens share a letter.
 */
export const ALLERGEN_CODES: Record<AllergenCode, string> = {
  gluten: "G",
  crustaceans: "V",
  eggs: "M",
  fish: "K",
  peanuts: "H",
  soybeans: "O",
  milk: "L",
  nuts: "P",
  celery: "T",
  mustard: "N",
  sesame: "E",
  sulphites: "F",
  lupin: "U",
  molluscs: "B",
};

export type AllergenCodes = Partial<Record<AllergenCode, string>>;

/** The letter of an allergen: from `codes` when given, else `ALLERGEN_CODES`. */
export function allergenLetter(a: Allergen, codes?: AllergenCodes): string {
  return codes?.[a.code] ?? ALLERGEN_CODES[a.code];
}

/** The display name of an allergen: the API name, else the fixed word for its code. */
export function allergenName(a: Allergen, lang: SiteLang): string {
  return a.name || dictionary(lang).allergenShort[a.code];
}

/** Each allergen code once (the first seen), in order: the rows of an allergen legend. */
export function uniqueAllergens(allergens: Allergen[]): Allergen[] {
  const seen = new Map<string, Allergen>();
  for (const a of allergens) if (!seen.has(a.code)) seen.set(a.code, a);
  return [...seen.values()];
}
