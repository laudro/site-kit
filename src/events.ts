import { dictionary } from "./i18n";
import { localeOf } from "./format";
import type { SiteLang } from "./lang";

/** Month (short, no trailing dot) and two-digit day of a `YYYY-MM-DD` date, for the date badge. */
export function eventDateParts(isoDate: string, lang: SiteLang): { month: string; day: string } {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  const locale = localeOf(lang);
  return {
    month: new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
      .format(date)
      .replace(/\.$/, ""),
    day: String(d ?? "").padStart(2, "0"),
  };
}

/**
 * Sold-out word when the event is sold out, else "12 kohta vaba" when the seat count is known.
 * At most one of the two is set.
 */
export function eventAvailability(
  soldOut: boolean,
  seatsLeft: number | undefined,
  lang: SiteLang,
): { soldOutLabel: string | null; seatsText: string | null } {
  const d = dictionary(lang);
  return {
    soldOutLabel: soldOut ? d.events.soldOut : null,
    seatsText: !soldOut && seatsLeft !== undefined ? d.events.seatsLeft(seatsLeft) : null,
  };
}
