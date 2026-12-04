import type {
  HoursDay,
  KindHours,
  LocationHours,
  LunchDayResponse,
  Menu,
  Site,
} from "@laudrohq/contracts";

const LOC = "a2000000-0000-4000-8000-000000000001";

function kind(
  opens: string,
  closes: string,
  date: string,
  special = false,
  note: string | null = null,
): KindHours {
  return {
    closed: false,
    special,
    note,
    intervals: [
      {
        opens,
        closes,
        opens_at: `${date}T${opens}:00+02:00`,
        closes_at: `${date}T${closes}:00+02:00`,
      },
    ],
  };
}

const closed = (special = true, note: string | null = null): KindHours => ({
  closed: true,
  intervals: [],
  special,
  note,
});

function day(
  date: string,
  weekday: number,
  open: KindHours | null,
  holiday: string | null = null,
): HoursDay {
  return { date, weekday, holiday, open, kitchen: null, booking: null, lunch: null };
}

/** Mon 2026-11-16 to Sun 2026-11-22; Mon–Fri 11–22, Sat 12–23, Sun closed by a special row. */
export const hours: LocationHours = {
  location_id: LOC,
  timezone: "Europe/Tallinn",
  days: [
    day("2026-11-16", 1, kind("11:00", "22:00", "2026-11-16")),
    day("2026-11-17", 2, kind("11:00", "22:00", "2026-11-17")),
    day("2026-11-18", 3, kind("11:00", "22:00", "2026-11-18")),
    day("2026-11-19", 4, kind("11:00", "22:00", "2026-11-19")),
    day("2026-11-20", 5, kind("11:00", "22:00", "2026-11-20")),
    day("2026-11-21", 6, kind("12:00", "23:00", "2026-11-21")),
    day("2026-11-22", 7, closed(true, "Private event")),
  ],
};

export const menu: Menu = {
  id: "a5000000-0000-4000-8000-000000000001",
  name: "Menüü",
  description: null,
  kind: "main",
  lang_fallback: false,
  sections: [
    {
      id: "a5100000-0000-4000-8000-000000000001",
      name: "Supid",
      description: null,
      lang_fallback: false,
      items: [
        {
          id: "a5200000-0000-4000-8000-000000000001",
          name: "Kalasupp",
          description: "Suitsukala ja koor",
          tagline: null,
          ingredients: null,
          price: { cents: 850, currency: "EUR" },
          sold_out: false,
          sold_out_until: null,
          image: null,
          allergens: [
            { code: "fish", name: "kala", icon: null, state: "contains" },
            { code: "milk", name: "piim", icon: null, state: "may_contain" },
          ],
          tags: ["gluten_free"],
          variants: [],
          lang_fallback: false,
        },
        {
          id: "a5200000-0000-4000-8000-000000000002",
          name: "Seljanka",
          description: null,
          tagline: null,
          ingredients: null,
          price: null,
          sold_out: true,
          sold_out_until: "2026-11-16",
          image: null,
          allergens: [],
          tags: [],
          variants: [
            {
              id: "a5300000-0000-4000-8000-000000000001",
              name: "Väike",
              price: { cents: 500, currency: "EUR" },
              lang_fallback: false,
            },
            {
              id: "a5300000-0000-4000-8000-000000000002",
              name: "Suur",
              price: { cents: 750, currency: "EUR" },
              lang_fallback: false,
            },
          ],
          lang_fallback: false,
        },
      ],
    },
  ],
};

export const lunch: LunchDayResponse = {
  date: "2026-11-16",
  location_id: LOC,
  next_date: "2026-11-17",
  lang: "et",
  offer: {
    id: "a6000000-0000-4000-8000-000000000001",
    location_id: LOC,
    date: "2026-11-16",
    status: "live",
    set_price: { cents: 990, currency: "EUR" },
    served_from: "11:00",
    served_to: "15:00",
    note: null,
    lang_fallback: false,
    items: [
      {
        id: "a6100000-0000-4000-8000-000000000001",
        name: "Hernesupp",
        description: null,
        price: null,
        allergens: [],
        tags: ["vegan"],
        sold_out: false,
        lang_fallback: false,
      },
    ],
  },
};

export const site: Site = {
  id: "a1000000-0000-4000-8000-000000000001",
  site_id: "a3000000-0000-4000-8000-000000000001",
  name: "Kohvik Meri",
  short_name: "Meri",
  status: "demo",
  timezone: "Europe/Tallinn",
  default_lang: "et",
  languages: ["et", "en"],
  logo: null,
  brand: {},
  social_links: { instagram: "https://instagram.example.com/meri", bad: "javascript:alert(1)" },
  booking_mode: "request",
  contact: { phone: "+372 5555 0000", email: "info@example.com", address: "Sadama 1, Tallinn" },
  lang: "et",
  lang_fallback: false,
} as unknown as Site;
