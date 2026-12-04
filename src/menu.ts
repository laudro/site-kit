import type { Allergen, Menu, Money } from "@laudrohq/contracts";
import { formatDate, formatMoney } from "./format";
import { dictionary } from "./i18n";
import type { SiteLang } from "./lang";

/** A price as text (`8,50 €`), or null when there is no price. Items, variants, lunch and sets. */
export function priceLabel(price: Money | null | undefined, lang: SiteLang): string | null {
  return price ? formatMoney(price, lang) : null;
}

/** ` (taas saadaval 16. november)` (et) or ` until 16 November` (en) for the date an item is back, or null when the date is unknown. */
export function soldOutUntilLabel(until: string | null | undefined, lang: SiteLang): string | null {
  return until ? ` ${dictionary(lang).soldOutUntil(formatDate(until, lang))}` : null;
}

/**
 * Heading plan of a menu list: whether menu names show (default: more than one menu) and the
 * level of the section names (one below the menu name when it shows).
 */
export function menuHeadings(
  menuCount: number,
  showMenuNames: boolean | undefined,
  headingLevel: number,
): { showNames: boolean; sectionLevel: number } {
  const showNames = showMenuNames ?? menuCount > 1;
  return { showNames, sectionLevel: showNames ? headingLevel + 1 : headingLevel };
}

/** Every allergen of every item of a menu, in page order (with repeats), for the legend. */
export function menuAllergens(menu: Menu): Allergen[] {
  return menu.sections.flatMap((section) => section.items.flatMap((i) => i.allergens));
}
