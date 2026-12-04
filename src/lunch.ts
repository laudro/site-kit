import type { LunchDayResponse } from "@laudrohq/contracts";
import { capitalize, formatDate, formatDayMonth } from "./format";
import { isoWeekday } from "./hours";
import { dictionary } from "./i18n";
import type { SiteLang } from "./lang";

/** Is the lunch date today? `today` is the restaurant's `YYYY-MM-DD`; false when it is unknown. */
export function lunchIsToday(date: string, today: string | undefined): boolean {
  return !!today && date === today;
}

/** "Kolmapäev, 18.11": weekday and day.month of a lunch date. */
export function lunchDayLabel(date: string, lang: SiteLang): string {
  const d = dictionary(lang);
  return `${capitalize(d.weekdays[(isoWeekday(date) - 1) as 0], lang)}, ${formatDayMonth(date)}`;
}

/** Does the lunch day have an offer with at least one item? */
export function hasLunchOffer(lunch: Pick<LunchDayResponse, "offer">): boolean {
  return !!lunch.offer && lunch.offer.items.length > 0;
}

/** Does the lunch week have a day with an offer on or after `today` (`YYYY-MM-DD`)? */
export function hasLunchFrom(
  lunch: { days: { date: string; offer: { items: readonly unknown[] } | null }[] },
  today: string,
): boolean {
  return lunch.days.some((d) => d.date >= today && !!d.offer && d.offer.items.length > 0);
}

/**
 * Empty state: "no lunch today" (with `week: true`: "no lunch this week") and, when known, the
 * line for the next lunch date.
 */
export function lunchEmpty(
  lunch: Pick<LunchDayResponse, "next_date">,
  lang: SiteLang,
  opts?: { week?: boolean },
): { message: string; next: string | null } {
  const d = dictionary(lang);
  return {
    message: opts?.week ? d.noLunchWeek : d.noLunch,
    next: lunch.next_date ? d.nextLunch(formatDate(lunch.next_date, lang, true)) : null,
  };
}

/** "Kell 11:00–14:00", or null unless both times are set. */
export function lunchServed(
  offer: { served_from: string | null; served_to: string | null },
  lang: SiteLang,
): string | null {
  return offer.served_from && offer.served_to
    ? dictionary(lang).servedBetween(offer.served_from, offer.served_to)
    : null;
}
