import type { AllergenCode, DietTag, EventKind } from "@laudrohq/contracts";
import {
  formatList,
  intlLocale,
  messages,
  pluralText,
  format,
  type MessageValue,
  siteMessagesVersion,
  type PackFile,
} from "./messages";

/**
 * Fixed UI words. These never go through AI translation.
 * Sites can pass their own labels to any component to override a word.
 */
export interface Dictionary {
  langName: string;
  weekdays: [string, string, string, string, string, string, string];
  weekdaysShort: [string, string, string, string, string, string, string];
  today: string;
  tomorrow: string;
  openNow: string;
  closedNow: string;
  closesAt: (time: string) => string;
  opensAt: (when: string) => string;
  closed: string;
  openingHours: string;
  kitchen: string;
  holiday: string;
  specialDay: string;
  lunch: string;
  lunchToday: string;
  noLunch: string;
  noLunchWeek: string;
  nextLunch: (date: string) => string;
  soldOutUntil: (date: string) => string;
  servedBetween: (from: string, to: string) => string;
  setPrice: string;
  /** Between two times or days in the table format: "11:00 kuni 22:00". */
  to: string;
  language: string;
  /** "Suletud: 24.12 ja 25.12". Dates are `dd.mm`. */
  closedOn: (dates: string[]) => string;
  visit: string;
  pages: string;
  menu: string;
  /** Header: accessible name of the phone menu button. */
  openMenu: string;
  /** Header: short book label on phone. */
  bookShort: string;
  /** Header: accessible name of the main navigation. */
  mainNav: string;
  soldOut: string;
  allergens: string;
  mayContain: string;
  ingredients: string;
  tags: Record<DietTag, string>;
  allergenShort: Record<AllergenCode, string>;
  booking: {
    title: string;
    note: string;
    /** "4 guests" for a booking summary. */
    guests: (n: number) => string;
    fewer: string;
    more: string;
    fullHint: string;
    today: string;
    tomorrow: string;
    submit: string;
  };
  events: {
    seatsLeft: (n: number) => string;
    soldOut: string;
  };
  form: {
    date: string;
    time: string;
    partySize: string;
    name: string;
    phone: string;
    email: string;
    emailOptional: string;
    note: string;
    send: string;
    /** Submit text per form. `send` stays as the generic one. */
    sendBooking: string;
    sendMessage: string;
    sendEvent: string;
    sending: string;
    sent: string;
    bookingSent: string;
    eventSent: string;
    contactSent: string;
    required: string;
    /** Field-specific text when a value is too short. */
    tooShort: { phone: string };
    invalid: string;
    invalidPhone: string;
    /** An email field that is not a valid address. */
    invalidEmail: string;
    /** Booking rule texts, by API field code. */
    closed: string;
    outsideHours: string;
    past: string;
    tooFar: string;
    tooSoon: string;
    outOfRange: string;
    invalidDate: string;
    rateLimited: string;
    failed: string;
    failedCall: (phone: string) => string;
    /** The form token stayed refused after one retry with a fresh one: reload the page. */
    expired: string;
    eventDate: string;
    guests: string;
    kind: string;
    kinds: Record<EventKind, string>;
    budget: string;
    package: string;
    noPackage: string;
    /** After a package price: "45 € / in". */
    perPerson: string;
    company: string;
    message: string;
    sendAnother: string;
    /** "Send another" after a contact message. */
    sendAnotherMessage: string;
  };
}

const ALLERGEN_CODES = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soybeans",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const satisfies readonly AllergenCode[];
const TAGS = [
  "vegan",
  "vegetarian",
  "gluten_free",
  "lactose_free",
  "spicy",
  "new",
  "popular",
  "chef_choice",
  "kids",
] as const satisfies readonly DietTag[];
const EVENT_KINDS = [
  "company",
  "birthday",
  "wedding",
  "other",
] as const satisfies readonly EventKind[];

/** Monday to Sunday from Intl (2024-01-01 is a Monday). */
function weekdayNames(lang: string, weekday: "long" | "short"): Dictionary["weekdays"] {
  const f = new Intl.DateTimeFormat(intlLocale(lang), { weekday, timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) =>
    f.format(new Date(Date.UTC(2024, 0, 1 + i))),
  ) as Dictionary["weekdays"];
}

function build(lang: string, siteOverrides?: PackFile): Dictionary {
  const m = messages(lang, siteOverrides);
  const t = (key: string): string => {
    const v: MessageValue | undefined = m[key];
    return typeof v === "string" ? v : (v?.other ?? key);
  };
  const f = (key: string, params: Record<string, string | number>): string =>
    format(t(key), params);
  const n = (key: string, count: number): string => {
    const v = m[key];
    return v === undefined ? key : pluralText(lang, v, count, { count });
  };
  const record = <K extends string>(prefix: string, keys: readonly K[]) =>
    Object.fromEntries(keys.map((k) => [k, t(`${prefix}.${k}`)])) as Record<K, string>;
  return {
    langName: t("langName"),
    weekdays: weekdayNames(lang, "long"),
    weekdaysShort: weekdayNames(lang, "short"),
    today: t("today"),
    tomorrow: t("tomorrow"),
    openNow: t("openNow"),
    closedNow: t("closedNow"),
    closesAt: (time) => f("closesAt", { time }),
    opensAt: (when) => f("opensAt", { when }),
    closed: t("closed"),
    openingHours: t("openingHours"),
    kitchen: t("kitchen"),
    holiday: t("holiday"),
    specialDay: t("specialDay"),
    lunch: t("lunch"),
    lunchToday: t("lunchToday"),
    noLunch: t("noLunch"),
    noLunchWeek: t("noLunchWeek"),
    nextLunch: (date) => f("nextLunch", { date }),
    soldOutUntil: (date) => f("soldOutUntil", { date }),
    servedBetween: (from, to) => f("servedBetween", { from, to }),
    setPrice: t("setPrice"),
    to: t("to"),
    language: t("language"),
    closedOn: (dates) => f("closedOn", { dates: formatList(lang, dates) }),
    visit: t("visit"),
    pages: t("pages"),
    menu: t("menu"),
    openMenu: t("openMenu"),
    bookShort: t("bookShort"),
    mainNav: t("mainNav"),
    soldOut: t("soldOut"),
    allergens: t("allergens"),
    mayContain: t("mayContain"),
    ingredients: t("ingredients"),
    tags: record("tags", TAGS),
    allergenShort: record("allergenShort", ALLERGEN_CODES),
    booking: {
      title: t("booking.title"),
      note: t("booking.note"),
      guests: (count) => n("booking.guests", count),
      fewer: t("booking.fewer"),
      more: t("booking.more"),
      fullHint: t("booking.fullHint"),
      today: t("booking.today"),
      tomorrow: t("booking.tomorrow"),
      submit: t("booking.submit"),
    },
    events: { seatsLeft: (count) => n("events.seatsLeft", count), soldOut: t("events.soldOut") },
    form: {
      date: t("form.date"),
      time: t("form.time"),
      partySize: t("form.partySize"),
      name: t("form.name"),
      phone: t("form.phone"),
      email: t("form.email"),
      emailOptional: t("form.emailOptional"),
      note: t("form.note"),
      send: t("form.send"),
      sendBooking: t("form.sendBooking"),
      sendMessage: t("form.sendMessage"),
      sendEvent: t("form.sendEvent"),
      sending: t("form.sending"),
      sent: t("form.sent"),
      bookingSent: t("form.bookingSent"),
      eventSent: t("form.eventSent"),
      contactSent: t("form.contactSent"),
      required: t("form.required"),
      tooShort: { phone: t("form.tooShort.phone") },
      invalid: t("form.invalid"),
      invalidPhone: t("form.invalidPhone"),
      invalidEmail: t("form.invalidEmail"),
      closed: t("form.closed"),
      outsideHours: t("form.outsideHours"),
      past: t("form.past"),
      tooFar: t("form.tooFar"),
      tooSoon: t("form.tooSoon"),
      outOfRange: t("form.outOfRange"),
      invalidDate: t("form.invalidDate"),
      rateLimited: t("form.rateLimited"),
      failed: t("form.failed"),
      failedCall: (phone) => f("form.failedCall", { phone }),
      expired: t("form.expired"),
      eventDate: t("form.eventDate"),
      guests: t("form.guests"),
      kind: t("form.kind"),
      kinds: record("form.kinds", EVENT_KINDS),
      budget: t("form.budget"),
      package: t("form.package"),
      noPackage: t("form.noPackage"),
      perPerson: t("form.perPerson"),
      company: t("form.company"),
      message: t("form.message"),
      sendAnother: t("form.sendAnother"),
      sendAnotherMessage: t("form.sendAnotherMessage"),
    },
  };
}

const cache = new Map<string, Dictionary>();
let cacheVersion = 0;

/**
 * The words of a page. `siteOverrides` is the site's own `src/messages/<lang>.json`: its keys win.
 * An unknown language gives English.
 */
export function dictionary(lang: string, siteOverrides?: PackFile): Dictionary {
  if (siteOverrides) return build(lang, siteOverrides);
  if (cacheVersion !== siteMessagesVersion()) {
    cache.clear();
    cacheVersion = siteMessagesVersion();
  }
  let d = cache.get(lang);
  if (!d) {
    d = build(lang);
    cache.set(lang, d);
  }
  return d;
}
