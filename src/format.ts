import type { Money } from "@laudrohq/contracts";
import type { SiteLang } from "./lang";
import { intlLocale } from "./messages";

/** Intl locale of a page language. `en` is `en-GB` and `et` is `et-EE`; any other code goes to Intl as is. */
export function localeOf(lang: SiteLang): string {
  if (lang === "en") return "en-GB";
  if (lang === "et") return "et-EE";
  return intlLocale(lang);
}

/** `1250` cents as `12,50 €` (et) or `€12.50` (en). Whole euros drop the decimals. */
export function formatMoney(money: Money | null | undefined, lang: SiteLang): string {
  if (!money) return "";
  const whole = money.cents % 100 === 0;
  return new Intl.NumberFormat(localeOf(lang), {
    style: "currency",
    currency: money.currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(money.cents / 100);
}

/** Price for JSON-LD: `"12.50"`. */
export function moneyAmount(money: Money): string {
  return (money.cents / 100).toFixed(2);
}

/** `"09:00"` stays `"09:00"`; an ISO date-time becomes local wall time in `timeZone`. */
export function formatTime(value: string, timeZone?: string): string {
  if (/^\d{2}:\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

/** `2026-11-16` as `16. november` (et) or `16 November` (en). */
export function formatDate(isoDate: string, lang: SiteLang, withWeekday = false): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: "numeric",
    month: "long",
    weekday: withWeekday ? "long" : undefined,
    timeZone: "UTC",
  }).format(date);
}

/** `2026-11-27` as `Fri 27 Nov` (en) or `R 27. nov` (et). */
export function formatShortDate(isoDate: string, lang: SiteLang): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  const parts = new Intl.DateTimeFormat(localeOf(lang), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  // A locale that writes a dot after the day (`27. nov`) keeps it.
  const afterDay = parts[parts.findIndex((p) => p.type === "day") + 1];
  const dot = afterDay?.type === "literal" && afterDay.value.trim() === "." ? "." : "";
  return `${get("weekday")} ${get("day")}${dot} ${get("month")}`;
}

/** Today's date (`YYYY-MM-DD`) in a time zone. */
export function isoDateIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Calendar maths on `YYYY-MM-DD` strings. */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return date.toISOString().slice(0, 10);
}

/** `2026-11-18` as `18.11`. */
export function formatDayMonth(isoDate: string): string {
  const [, m, d] = isoDate.split("-");
  return `${d ?? ""}.${m ?? ""}`;
}

/** Upper-case the first letter: `kolmapäev` becomes `Kolmapäev`. */
export function capitalize(text: string, lang: SiteLang): string {
  return text.charAt(0).toLocaleUpperCase(localeOf(lang)) + text.slice(1);
}
