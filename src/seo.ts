import type {
  BookingResponse,
  Location,
  LocationHours,
  LunchDayResponse,
  Menu,
  Site,
} from "@laudrohq/contracts";
import { formatMoney } from "./format";
import { dictionary } from "./i18n";
import { groupWeekly, specialDays, weeklyPattern } from "./hours";
import { word } from "./messages";
import { absoluteUrl, type SiteLang } from "./lang";
import { soldOutUntilLabel } from "./menu";

/** One page of the site in each language: `{ en: "/book", fi: "/fi/book" }`. */
export type LocalizedPaths = Record<SiteLang, string>;

export interface SitemapRoute {
  paths: LocalizedPaths;
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency?: SitemapRoute["changeFrequency"];
  priority?: number;
  alternates: { languages: Record<string, string> };
}

/**
 * URL of a page for the canonical link, `hreflang` and the sitemap. Like `absoluteUrl`, but a
 * bare origin has no trailing slash, the way Next.js writes the canonical link. One form
 * everywhere keeps the sitemap and the canonical byte-identical.
 */
export function pageUrl(baseUrl: string, path: string): string {
  return absoluteUrl(baseUrl, path).replace(/^([a-z]+:\/\/[^/]+)\/$/, "$1");
}

/**
 * Entries for Next.js `app/sitemap.ts` (same shape as `MetadataRoute.Sitemap`): one entry per
 * language that is served, each with `hreflang` alternates for every served language and
 * `x-default` (the default language).
 */
export function buildSitemap(opts: {
  baseUrl: string;
  routes: SitemapRoute[];
  /** The site's `default_lang`: its URL is `x-default`. */
  defaultLang: SiteLang;
  /** Served languages. Default: every language of the route's paths. */
  langs?: readonly SiteLang[];
  lastModified?: Date;
}): SitemapEntry[] {
  const out: SitemapEntry[] = [];
  for (const r of opts.routes) {
    const langs = (opts.langs ?? Object.keys(r.paths)).filter((l) => r.paths[l] !== undefined);
    const languages: Record<string, string> = {};
    for (const l of langs) languages[l] = pageUrl(opts.baseUrl, r.paths[l] ?? "/");
    languages["x-default"] = pageUrl(opts.baseUrl, r.paths[opts.defaultLang] ?? "/");
    for (const l of langs) {
      out.push({
        url: pageUrl(opts.baseUrl, r.paths[l] ?? "/"),
        ...(opts.lastModified ? { lastModified: opts.lastModified } : {}),
        ...(r.changeFrequency ? { changeFrequency: r.changeFrequency } : {}),
        ...(r.priority !== undefined ? { priority: r.priority } : {}),
        alternates: { languages },
      });
    }
  }
  return out;
}

/**
 * Next.js `app/robots.ts` content. A demo restaurant (or `noindex`) blocks every crawler;
 * otherwise everything but `/api/` is open and the sitemap is listed.
 */
export function buildRobots(opts: { baseUrl: string; noindex?: boolean }): {
  rules: { userAgent: string; allow?: string; disallow?: string | string[] };
  sitemap?: string;
} {
  if (opts.noindex) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: absoluteUrl(opts.baseUrl, "/sitemap.xml"),
  };
}

/** Next.js `metadata.alternates` for a page: canonical plus `hreflang` links. */
export function alternatesFor(
  baseUrl: string,
  paths: LocalizedPaths,
  lang: SiteLang,
  defaultLang: SiteLang,
) {
  const languages: Record<string, string> = {};
  for (const [l, p] of Object.entries(paths)) languages[l] = pageUrl(baseUrl, p);
  languages["x-default"] = pageUrl(baseUrl, paths[defaultLang] ?? "/");
  return { canonical: pageUrl(baseUrl, paths[lang] ?? "/"), languages };
}

export interface LlmsTxtInput {
  baseUrl: string;
  lang: SiteLang;
  site: Site;
  location?: Location | null;
  hours?: Pick<LocationHours, "days"> | null;
  menus?: Menu[];
  lunch?: LunchDayResponse | null;
  booking?: BookingResponse | null;
  /** Site paths for links. */
  links: { menu: string; booking?: string; events?: string };
  /** One line about the place; written by the site. */
  summary?: string;
  /** Max menu items listed per section. Default 30. */
  maxItemsPerSection?: number;
  /** Writes the phone like the pages do (`+372 5555 0000`). Without it the phone stays as given. */
  formatPhone?: (phone: string) => string;
}

/**
 * `llms.txt`: a plain Markdown summary for AI assistants (what, where, hours, menu, how to
 * book). Only public data from the API. No personal data.
 */
export function buildLlmsTxt(input: LlmsTxtInput): string {
  const { site, location, lang } = input;
  const soldOut = dictionary(lang).soldOut;
  const w = (key: string, params?: Record<string, string>) => word(lang, `llms.${key}`, params);
  const url = (p: string) => absoluteUrl(input.baseUrl, p);
  const lines: string[] = [`# ${site.name}`, ""];
  if (input.summary) lines.push(`> ${input.summary}`, "");

  lines.push(`## ${w("location")}`, "");
  const address = location
    ? [location.address, [location.postcode, location.city].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(", ")
    : site.contact.address;
  if (address) lines.push(`- ${w("address")}: ${address}`);
  const rawPhone = location?.phone ?? site.contact.phone;
  const phone = rawPhone && input.formatPhone ? input.formatPhone(rawPhone) : rawPhone;
  if (phone) lines.push(`- ${w("phone")}: ${phone}`);
  const email = location?.email ?? site.contact.email;
  if (email) lines.push(`- ${w("email")}: ${email}`);
  if (location?.google_maps_url) lines.push(`- ${w("map")}: ${location.google_maps_url}`);
  lines.push(`- ${w("website")}: ${url("/")}`, "");

  if (input.hours) {
    lines.push(`## ${w("hours")}`, "");
    for (const g of groupWeekly(weeklyPattern(input.hours), lang))
      lines.push(`- ${g.days}: ${g.hours}`);
    for (const s of specialDays(input.hours)) {
      const label = s.closed
        ? w("closed")
        : s.intervals.map((i) => `${i.opens}–${i.closes}`).join(", ");
      const why = s.note ?? s.holiday;
      lines.push(`- ${s.date}: ${label}${why ? ` (${why})` : ""}`);
    }
    lines.push("");
  }

  const offer = input.lunch?.offer;
  if (offer) {
    lines.push(`## ${w("lunch", { date: offer.date })}`, "");
    if (offer.served_from && offer.served_to)
      lines.push(`${offer.served_from}–${offer.served_to}`, "");
    if (offer.set_price) lines.push(`- ${w("setMenu")}: ${formatMoney(offer.set_price, lang)}`);
    for (const i of offer.items)
      lines.push(
        `- ${i.name}${i.price ? `: ${formatMoney(i.price, lang)}` : ""}${i.sold_out ? ` (${soldOut})` : ""}`,
      );
    lines.push("");
  }

  const max = input.maxItemsPerSection ?? 30;
  lines.push(`## ${w("menu")}`, "", url(input.links.menu), "");
  for (const menu of input.menus ?? []) {
    lines.push(`### ${menu.name}`, "");
    for (const s of menu.sections) {
      lines.push(`#### ${s.name}`, "");
      for (const i of s.items.slice(0, max)) {
        const price = i.price
          ? formatMoney(i.price, lang)
          : i.variants.map((v) => `${v.name} ${formatMoney(v.price, lang)}`.trim()).join(" / ");
        const mark = i.sold_out
          ? ` – ${soldOut}${soldOutUntilLabel(i.sold_out_until, lang) ?? ""}`
          : "";
        lines.push(`- ${i.name}${price ? `: ${price}` : ""}${mark}`);
      }
      lines.push("");
    }
  }

  lines.push(`## ${w("booking")}`, "");
  const b = input.booking?.locations[0];
  const mode = input.booking?.mode ?? site.booking_mode;
  if ((mode === "provider" || mode === "both") && b?.provider_url) {
    lines.push(`- ${w("bookOnline")}: ${b.provider_url}`);
  }
  if ((mode === "request" || mode === "both") && input.links.booking) {
    lines.push(`- ${w("bookingRequest")}: ${url(input.links.booking)}`);
  }
  if (phone) lines.push(`- ${w("call")}: ${phone}`);
  if (input.links.events) lines.push(`- ${w("events")}: ${url(input.links.events)}`);
  lines.push("");
  return lines.join("\n");
}
