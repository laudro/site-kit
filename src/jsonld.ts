import type { DietTag, Location, LocationHours, Menu, MenuItem, Site } from "@laudrohq/contracts";
import { moneyAmount } from "./format";
import { isoWeekday, specialDays, weeklyPattern } from "./hours";

/** JSON for a `<script type="application/ld+json">`, with `<` escaped so it cannot end the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const DAY_URLS = [
  "https://schema.org/Monday",
  "https://schema.org/Tuesday",
  "https://schema.org/Wednesday",
  "https://schema.org/Thursday",
  "https://schema.org/Friday",
  "https://schema.org/Saturday",
  "https://schema.org/Sunday",
] as const;

const DIETS: Partial<Record<DietTag, string>> = {
  vegan: "https://schema.org/VeganDiet",
  vegetarian: "https://schema.org/VegetarianDiet",
  gluten_free: "https://schema.org/GlutenFreeDiet",
  lactose_free: "https://schema.org/LowLactoseDiet",
};

type Json = Record<string, unknown>;

/**
 * `OpeningHoursSpecification` list: the regular week, then special dates with
 * `validFrom`/`validThrough`. A closed special date is `00:00`–`00:00`, as schema.org asks.
 */
export function openingHoursSpecification(hours: Pick<LocationHours, "days">): Json[] {
  const out: Json[] = [];
  for (const slot of weeklyPattern(hours)) {
    for (const iv of slot.intervals) {
      out.push({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: DAY_URLS[slot.weekday - 1],
        opens: iv.opens,
        closes: iv.closes,
      });
    }
  }
  for (const day of specialDays(hours)) {
    const base = {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: DAY_URLS[isoWeekday(day.date) - 1],
      validFrom: day.date,
      validThrough: day.date,
    };
    if (day.closed || day.intervals.length === 0)
      out.push({ ...base, opens: "00:00", closes: "00:00" });
    else for (const iv of day.intervals) out.push({ ...base, opens: iv.opens, closes: iv.closes });
  }
  return out;
}

function menuItemJsonLd(item: MenuItem): Json {
  const offers: Json[] = [];
  if (item.price) {
    offers.push({
      "@type": "Offer",
      price: moneyAmount(item.price),
      priceCurrency: item.price.currency,
    });
  }
  for (const v of item.variants) {
    if (!v.price) continue;
    offers.push({
      "@type": "Offer",
      name: v.name,
      price: moneyAmount(v.price),
      priceCurrency: v.price.currency,
    });
  }
  const diets = item.tags.map((t) => DIETS[t]).filter((d): d is string => !!d);
  return {
    "@type": "MenuItem",
    name: item.name,
    ...(item.description ? { description: item.description } : {}),
    ...(item.image ? { image: item.image.url } : {}),
    ...(offers.length === 1 ? { offers: offers[0] } : offers.length > 1 ? { offers } : {}),
    ...(diets.length ? { suitableForDiet: diets.length === 1 ? diets[0] : diets } : {}),
  };
}

/** `Menu` → `MenuSection` → `MenuItem` with `offers` and `suitableForDiet`. */
export function menuJsonLd(menu: Menu, url?: string): Json {
  return {
    "@type": "Menu",
    name: menu.name,
    ...(url ? { url } : {}),
    ...(menu.description ? { description: menu.description } : {}),
    hasMenuSection: menu.sections.map((s) => ({
      "@type": "MenuSection",
      name: s.name,
      ...(s.description ? { description: s.description } : {}),
      hasMenuItem: s.items.map(menuItemJsonLd),
    })),
  };
}

export interface RestaurantJsonLdInput {
  site: Site;
  /** Main location. */
  location?: Location | null;
  hours?: Pick<LocationHours, "days"> | null;
  /** Full menus to embed under `hasMenu`. Without them, `menuUrl` is used. */
  menus?: Menu[];
  menuUrl?: string;
  /** Canonical URL of the site's home page in this language. */
  url: string;
  /**
   * The site root (`https://example.com`), for `@id`. One id for every language, so the
   * Estonian and English pages describe the same restaurant. Default: `url`.
   */
  siteUrl?: string;
  /** e.g. ["Estonian", "Seafood"]. The API has no cuisine field yet; the site sets it. */
  servesCuisine?: string[];
  priceRange?: string;
  image?: string;
}

/** schema.org `Restaurant` for the home page (and, with menus, the menu page). */
export function restaurantJsonLd(input: RestaurantJsonLdInput): Json {
  const { site, location } = input;
  const sameAs = Object.values(site.social_links).filter((u) => /^https?:\/\//.test(u));
  const image = input.image ?? site.logo?.url;
  const menus = input.menus?.filter((m) => m.sections.length > 0) ?? [];
  const hasMenu = menus.length
    ? menus.length === 1
      ? menuJsonLd(menus[0] as Menu, input.menuUrl)
      : menus.map((m) => menuJsonLd(m, input.menuUrl))
    : input.menuUrl;
  const phone = location?.phone ?? site.contact.phone;
  const email = location?.email ?? site.contact.email;
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": `${(input.siteUrl ?? input.url).replace(/\/$/, "")}/#restaurant`,
    name: site.name,
    url: input.url,
    ...(image ? { image } : {}),
    ...(site.logo ? { logo: site.logo.url } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(email ? { email } : {}),
    ...(location?.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: location.address,
            ...(location.city ? { addressLocality: location.city } : {}),
            ...(location.postcode ? { postalCode: location.postcode } : {}),
            addressCountry: location.country,
          },
        }
      : site.contact.address
        ? { address: site.contact.address }
        : {}),
    ...(location?.geo
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: location.geo.lat,
            longitude: location.geo.lng,
          },
        }
      : {}),
    ...(location?.google_maps_url ? { hasMap: location.google_maps_url } : {}),
    ...(input.hours ? { openingHoursSpecification: openingHoursSpecification(input.hours) } : {}),
    ...(input.servesCuisine?.length ? { servesCuisine: input.servesCuisine } : {}),
    ...(input.priceRange ? { priceRange: input.priceRange } : {}),
    acceptsReservations: site.booking_mode !== null,
    ...(hasMenu ? { hasMenu } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}
