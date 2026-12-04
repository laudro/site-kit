import type { HoursDay, HoursKind, KindHours, LocationHours } from "@laudrohq/contracts";
import { dictionary } from "./i18n";
import { hasOwnWord, word } from "./messages";
import { addDays, capitalize, formatDate, formatDayMonth, formatTime, isoDateIn } from "./format";
import type { SiteLang } from "./lang";

/**
 * `/v1/hours` range for a page: from yesterday (so an interval past midnight is included) to
 * `days - 1` days after today, in the restaurant time zone. The API takes at most 62 days.
 */
export function hoursRange(
  timeZone: string,
  now: Date = new Date(),
  days = 7,
): { from: string; to: string; today: string } {
  const today = isoDateIn(timeZone, now);
  const span = Math.min(Math.max(days, 1), 61);
  return { from: addDays(today, -1), to: addDays(today, span - 1), today };
}

export interface OpenStatus {
  open: boolean;
  /** End of the current interval (ISO with offset), when open. */
  closes_at: string | null;
  /** Start of the next known interval, when closed. */
  next_opens_at: string | null;
}

/**
 * Open at `now`? Same rule as the SDK's `openNow`, which only ships on its server entry; this
 * copy also runs in client components. The API intervals carry UTC offsets, so no time zone
 * maths is needed.
 */
export function openStatus(
  hours: Pick<LocationHours, "days">,
  now: Date = new Date(),
  kind: HoursKind = "open",
): OpenStatus {
  const t = now.getTime();
  let next: { at: number; iso: string } | null = null;
  for (const day of hours.days) {
    const k = day[kind];
    if (!k || k.closed) continue;
    for (const iv of k.intervals) {
      const opens = Date.parse(iv.opens_at);
      const closes = Date.parse(iv.closes_at);
      if (opens <= t && t < closes)
        return { open: true, closes_at: iv.closes_at, next_opens_at: null };
      if (opens > t && (!next || opens < next.at)) next = { at: opens, iso: iv.opens_at };
    }
  }
  return { open: false, closes_at: null, next_opens_at: next?.iso ?? null };
}

const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** "Open until 22:00", "Opens tomorrow at 09:00", "Closed". */
export function describeOpenStatus(
  status: OpenStatus,
  lang: SiteLang,
  timeZone: string,
  now: Date = new Date(),
): string {
  const d = dictionary(lang);
  if (status.open && status.closes_at) return d.closesAt(formatTime(status.closes_at, timeZone));
  if (!status.next_opens_at) return d.closedNow;
  const at = new Date(status.next_opens_at);
  const time = formatTime(status.next_opens_at, timeZone);
  const today = isoDateIn(timeZone, now);
  const day = isoDateIn(timeZone, at);
  const kell = word(lang, "at");
  if (day === today) return d.opensAt(`${kell} ${time}`);
  if (day === addDays(today, 1)) return d.opensAt(`${d.tomorrow} ${kell} ${time}`);
  const wd = isoWeekday(day);
  // "opens on <day>": a language's own pack or site file may give the weekday in the right case.
  const onKey = `weekdaysOn.${WEEKDAY_KEYS[wd - 1]}`;
  const weekday = hasOwnWord(lang, onKey) ? word(lang, onKey) : d.weekdays[(wd - 1) as 0];
  return d.opensAt(`${weekday} ${kell} ${time}`);
}

/** ISO weekday (1 = Monday) of a `YYYY-MM-DD` date. */
export function isoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const wd = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

function isoWeekOfDate(isoDate: string): string {
  // The ISO week-year is the year of the Thursday of that week.
  const thursday = addDays(isoDate, 4 - isoWeekday(isoDate));
  const year = Number(thursday.slice(0, 4));
  const jan1 = `${String(year).padStart(4, "0")}-01-01`;
  const dayOfYear = Math.round((Date.parse(thursday) - Date.parse(jan1)) / 86_400_000);
  return `${String(year).padStart(4, "0")}-W${String(Math.floor(dayOfYear / 7) + 1).padStart(2, "0")}`;
}

/** ISO 8601 week (`YYYY-Www`) of the calendar day of `date` in `timeZone`. The week-year can differ from the calendar year. */
export function isoWeek(date: Date, timeZone: string): string {
  return isoWeekOfDate(isoDateIn(timeZone, date));
}

/** The week `n` weeks after `week` (`YYYY-Www`); `n` may be negative. Throws on a bad week. */
export function addIsoWeeks(week: string, n: number): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!m || !Number.isInteger(n)) throw new Error(`Invalid ISO week "${week}", use YYYY-Www`);
  const year = Number(m[1]);
  const w = Number(m[2]);
  const jan4 = `${m[1]}-01-04`;
  const monday = addDays(jan4, 1 - isoWeekday(jan4) + (w - 1) * 7);
  // A week 53 that the year does not have rolls into the next year: reject it.
  if (isoWeekOfDate(monday) !== week)
    throw new Error(`Invalid ISO week "${week}": ${year} has no such week`);
  return isoWeekOfDate(addDays(monday, n * 7));
}

/** Days from `today` on, at most `count`. */
export function upcomingDays(
  hours: Pick<LocationHours, "days">,
  today: string,
  count = 7,
): HoursDay[] {
  return hours.days.filter((d) => d.date >= today).slice(0, count);
}

export interface WeeklySlot {
  weekday: number;
  intervals: { opens: string; closes: string }[];
}

/**
 * The regular week: for each weekday, the first date in range that no special row decided.
 * Weekdays not in range (or only seen on special days) are left out.
 */
export function weeklyPattern(
  hours: Pick<LocationHours, "days">,
  kind: HoursKind = "open",
): WeeklySlot[] {
  const seen = new Map<number, WeeklySlot>();
  for (const day of hours.days) {
    const k = day[kind];
    if (!k || k.special || seen.has(day.weekday)) continue;
    seen.set(day.weekday, {
      weekday: day.weekday,
      intervals: k.closed ? [] : k.intervals.map((i) => ({ opens: i.opens, closes: i.closes })),
    });
  }
  return [...seen.values()].sort((a, b) => a.weekday - b.weekday);
}

/**
 * Dates decided by a special row, for "special days" lists and JSON-LD. A holiday that keeps the
 * normal hours is not a special day (the day has `special: false`); a holiday with a special row is.
 */
export function specialDays(
  hours: Pick<LocationHours, "days">,
  kind: HoursKind = "open",
): {
  date: string;
  closed: boolean;
  intervals: { opens: string; closes: string }[];
  note: string | null;
  holiday: string | null;
}[] {
  return hours.days
    .filter((d) => d[kind]?.special)
    .map((d) => {
      const k = d[kind] as KindHours;
      return {
        date: d.date,
        closed: k.closed,
        intervals: k.intervals.map((i) => ({ opens: i.opens, closes: i.closes })),
        note: k.note,
        holiday: d.holiday,
      };
    });
}

export function intervalsLabel(
  intervals: { opens: string; closes: string }[],
  lang: SiteLang,
): string {
  if (intervals.length === 0) return dictionary(lang).closed;
  return intervals.map((i) => `${i.opens}–${i.closes}`).join(", ");
}

export interface WeeklyGroup {
  /** ISO weekdays, 1 = Monday. */
  from: number;
  to: number;
  days: string;
  hours: string;
  closed: boolean;
}

/** Like `groupWeekly`, with the weekday range and a closed flag for highlighting. */
export function groupWeeklyDetailed(pattern: WeeklySlot[], lang: SiteLang): WeeklyGroup[] {
  const d = dictionary(lang);
  const out: { from: number; to: number; hours: string; closed: boolean }[] = [];
  for (const slot of pattern) {
    const label = intervalsLabel(slot.intervals, lang);
    const closed = slot.intervals.length === 0;
    const last = out[out.length - 1];
    if (last && last.hours === label && last.to === slot.weekday - 1) last.to = slot.weekday;
    else out.push({ from: slot.weekday, to: slot.weekday, hours: label, closed });
  }
  const name = (n: number) => d.weekdaysShort[(n - 1) as 0];
  return out.map((g) => ({
    ...g,
    days: g.from === g.to ? name(g.from) : `${name(g.from)}–${name(g.to)}`,
  }));
}

/** Group equal consecutive weekdays: `[{ days: "E–N", hours: "09:00–22:00" }, ...]`. */
export function groupWeekly(
  pattern: WeeklySlot[],
  lang: SiteLang,
): { days: string; hours: string }[] {
  return groupWeeklyDetailed(pattern, lang).map(({ days, hours }) => ({ days, hours }));
}

/** A special day as `specialDays` returns it. */
export type SpecialDay = ReturnType<typeof specialDays>[number];

/** Special days of a kind, from `today` on (all when `today` is not given). */
export function specialDaysFrom(
  hours: Pick<LocationHours, "days">,
  kind: HoursKind = "open",
  today?: string,
): SpecialDay[] {
  return specialDays(hours, kind).filter((s) => !today || s.date >= today);
}

/**
 * Splits special days for the hours list. With `table`, closed days become a one-line notice
 * (`closedDates`) and only the rest is `listed`; otherwise everything is listed.
 */
export function splitSpecialDays(
  specials: SpecialDay[],
  table: boolean,
): {
  closedDates: string[];
  /** The same closed days with their note (`null` when none). */
  closedDays: { date: string; note: string | null }[];
  listed: SpecialDay[];
} {
  const closed = table ? specials.filter((x) => x.closed) : [];
  return {
    closedDates: closed.map((x) => x.date),
    closedDays: closed.map((x) => ({ date: x.date, note: x.note?.trim() || null })),
    listed: table ? specials.filter((x) => !x.closed) : specials,
  };
}

/**
 * "Suletud: 24.12 ja 25.12" for the closed dates (`YYYY-MM-DD`). A day given as
 * `{ date, note }` shows its note: "Suletud: 24.12 (Jõulud)".
 */
export function closedNoticeText(
  closedDates: (string | { date: string; note?: string | null })[],
  lang: SiteLang,
): string {
  return dictionary(lang).closedOn(
    closedDates.map((x) => {
      if (typeof x === "string") return formatDayMonth(x);
      const note = x.note?.trim();
      return note ? `${formatDayMonth(x.date)} (${note})` : formatDayMonth(x.date);
    }),
  );
}

/** Does `today` (`YYYY-MM-DD`) fall on a weekday of the group? False when `today` is not given. */
export function groupHasDay(group: Pick<WeeklyGroup, "from" | "to">, today?: string): boolean {
  return !!today && isoWeekday(today) >= group.from && isoWeekday(today) <= group.to;
}

/**
 * Text of one week row. `table`: "E kuni N" and "11:00 kuni 22:00", a single day as the full
 * name ("Laupäev"), a closed day capitalised. Otherwise the compact "E–N" and "11:00–22:00".
 */
export function weekRowLabels(
  g: WeeklyGroup,
  lang: SiteLang,
  table: boolean,
): { days: string; hours: string } {
  const d = dictionary(lang);
  const days =
    table && g.from === g.to
      ? capitalize(d.weekdays[(g.from - 1) as 0], lang)
      : table
        ? g.days.replace("–", ` ${d.to} `)
        : g.days;
  const range = table ? g.hours.replaceAll("–", ` ${d.to} `) : g.hours;
  return { days, hours: table && g.closed ? capitalize(g.hours, lang) : range };
}

function noteOf(k: { note: string | null } | null | undefined, holiday: string | null) {
  return k?.note || holiday ? (k?.note ?? holiday) : null;
}

/** One row of the "next days" view: date label ("täna" for today), hours, special flag, note. */
export function dayRowView(
  day: HoursDay,
  kind: HoursKind,
  lang: SiteLang,
  today: string | undefined,
): {
  date: string;
  isToday: boolean;
  dateLabel: string;
  label: string;
  special: boolean;
  note: string | null;
} {
  const d = dictionary(lang);
  const k = day[kind];
  const isToday = day.date === today;
  return {
    date: day.date,
    isToday,
    dateLabel: isToday ? d.today : formatDate(day.date, lang, true),
    label: !k || k.closed ? d.closed : intervalsLabel(k.intervals, lang),
    special: !!k?.special,
    note: noteOf(k, day.holiday),
  };
}

/** One row of the special days list: date, hours (or closed) and the note or holiday name. */
export function specialRowView(
  s: SpecialDay,
  lang: SiteLang,
): { date: string; dateLabel: string; label: string; note: string | null } {
  return {
    date: s.date,
    dateLabel: formatDate(s.date, lang, true),
    label: s.closed ? dictionary(lang).closed : intervalsLabel(s.intervals, lang),
    note: noteOf(s, s.holiday),
  };
}
