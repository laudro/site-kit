import type { EventKind, EventPackage } from "@laudrohq/contracts";
import { formatMoney } from "./format";
import { dictionary } from "./i18n";
import type { SiteLang } from "./lang";

/** Event kinds in the order the request form offers them. */
export const EVENT_KINDS: EventKind[] = ["company", "birthday", "wedding", "other"];

/** Euros as typed ("12,50") to cents; undefined when empty, NaN when not a number. */
export function budgetToCents(euros: string | undefined): number | undefined {
  if (euros === undefined) return undefined;
  const n = Number(euros.replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : Number.NaN;
}

/** `45 € / in`: the price text alone, no separator; "" when the package has no price. */
export function packagePriceLabel(
  pk: Pick<EventPackage, "price" | "price_unit">,
  lang: SiteLang,
): string {
  if (!pk.price) return "";
  const unit = pk.price_unit === "per_person" ? ` ${dictionary(lang).form.perPerson}` : "";
  return `${formatMoney(pk.price, lang)}${unit}`;
}
