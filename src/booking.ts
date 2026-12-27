import type { BookingLocation, HoursDay } from "@laudrohq/contracts";
import { addDays, capitalize, formatDayMonth, formatShortDate } from "./format";
import { cleanText } from "./forms";
import { isoWeekday } from "./hours";
import { dictionary } from "./i18n";
import type { SiteLang } from "./lang";

/** Last bookable date: `maxDaysAhead` days after today; undefined when there is no limit. */
export function maxBookingDate(
  today: string,
  maxDaysAhead: number | null | undefined,
): string | undefined {
  return maxDaysAhead ? addDays(today, maxDaysAhead) : undefined;
}

/** Party size limits of a location; 1 to 20 when the location is unknown. */
export function partyLimits(
  booking: Pick<BookingLocation, "min_party" | "max_party"> | null | undefined,
): { min: number; max: number } {
  return { min: booking?.min_party ?? 1, max: booking?.max_party ?? 20 };
}

/** `n` kept inside `min`..`max`. */
export function clampParty(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/** Party size to start with: 2, or the minimum when higher, never above the maximum. */
export function initialParty(min: number, max: number): number {
  return Math.min(Math.max(2, min), max);
}

/**
 * How many day buttons: at most `days`, and no day past `maxDaysAhead`. `days` counts today, and
 * the last day is at most `maxDaysAhead` days after today (as `maxBookingDate`), so
 * `bookingDayCount(n + 1, n)` shows every bookable day.
 */
export function bookingDayCount(days: number, maxDaysAhead: number | null | undefined): number {
  return Math.min(days, (maxDaysAhead ?? days - 1) + 1);
}

/** True when a day takes no booking: booking rows decide when there are any, else open hours. */
function dayClosed(day: HoursDay): boolean {
  const k = day.booking ?? day.open;
  return !k || k.closed || k.intervals.length === 0;
}

/** Note of a closed special day, from the kind that decides (the one `/booking-times` uses). */
function closedNote(day: HoursDay): string | undefined {
  const k = day.booking ?? day.open;
  const note = k?.special ? k.note?.trim() : undefined;
  return note || undefined;
}

/** True when every booking interval of the day ended at or before `now` ("HH:MM", local). */
function dayEnded(day: HoursDay, now: string): boolean {
  const k = day.booking ?? day.open;
  if (!k || k.closed || k.intervals.length === 0) return false;
  // `closes` earlier than `opens` runs past midnight: still open at any time today.
  return k.intervals.every((iv) => iv.closes > iv.opens && iv.closes <= now);
}

/**
 * Day buttons from today: "Täna", "Homme", then the weekday letter; with `dd.mm`. With `hours`
 * (the `days` of `/v1/hours`) each day found there also carries `closed`, and a closed special day with a note also carries `note`; a day missing from
 * `hours` stays unflagged. With `now` (restaurant local time "HH:MM"), today (index 0) is also
 * `closed` once every booking interval has ended at or before `now`.
 */
export function bookingDays(
  today: string,
  count: number,
  lang: SiteLang,
  hours?: readonly HoursDay[],
  now?: string,
): { iso: string; top: string; main: string; closed?: boolean; note?: string }[] {
  const d = dictionary(lang);
  const byDate = hours ? new Map(hours.map((h) => [h.date, h])) : null;
  return Array.from({ length: count }, (_, i) => {
    const iso = addDays(today, i);
    const top =
      i === 0
        ? d.booking.today
        : i === 1
          ? d.booking.tomorrow
          : d.weekdaysShort[(isoWeekday(iso) - 1) as 0];
    const out = { iso, top: capitalize(top, lang), main: formatDayMonth(iso) };
    const day = byDate?.get(iso);
    if (!day) return out;
    const closed = dayClosed(day) || (i === 0 && now !== undefined && dayEnded(day, now));
    const note = dayClosed(day) ? closedNote(day) : undefined;
    return { ...out, closed, ...(note ? { note } : {}) };
  });
}

/** "Fri 27 Nov, 19:00, 4 guests" / "R 27. nov, 19:00, 4 inimest". The date is a calendar date. */
export function bookingSummary(
  b: { date: string; time: string; party_size: number },
  lang: SiteLang,
): string {
  const day = formatShortDate(b.date, lang);
  return `${day}, ${b.time}, ${dictionary(lang).booking.guests(b.party_size)}`;
}

/** Time slots as buttons: full ones disabled, the chosen one pressed; `anyFull` shows the hint. */
export function bookingSlots(
  slots: { time: string; full?: boolean }[] | undefined,
  selected: string,
): { slots: { time: string; disabled: boolean; pressed: boolean }[]; anyFull: boolean } {
  const list = (slots ?? []).map((s) => ({
    time: s.time,
    disabled: !!s.full,
    pressed: s.time === selected,
  }));
  return { slots: list, anyFull: list.some((s) => s.disabled) };
}

interface BookingFields {
  date?: string | undefined;
  time?: string | undefined;
  party_size?: number | undefined;
  name?: string | undefined;
  phone?: string | undefined;
}

/** `{ [key]: value }` with the value trimmed; `{}` when it is missing or blank. */
function optionalField(key: string, v: string | undefined): Record<string, string> {
  const s = cleanText(v);
  return s === undefined ? {} : { [key]: s };
}

/**
 * Booking request body from cleaned field values; required text defaults to "". A missing or
 * blank phone sends no `phone` key: the API takes a phone, an email or both, and refuses `""`.
 */
export function bookingPayload(
  locationId: string | undefined,
  v: BookingFields,
): Record<string, unknown> {
  return {
    ...(locationId ? { location_id: locationId } : {}),
    date: v.date ?? "",
    time: v.time ?? "",
    party_size: v.party_size,
    name: v.name ?? "",
    ...optionalField("phone", v.phone),
  };
}

/**
 * Like `bookingPayload`, plus the optional e-mail and note of the full booking form. A missing
 * or blank phone, e-mail or note sends no key, so a guest can give only an e-mail.
 */
export function bookingRequestPayload(
  locationId: string | undefined,
  v: BookingFields & { email?: string | undefined; note?: string | undefined },
): Record<string, unknown> {
  return {
    ...bookingPayload(locationId, v),
    ...optionalField("email", v.email),
    ...optionalField("note", v.note),
  };
}
