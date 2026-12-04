import { describe, expect, it } from "vitest";
import {
  alternatesFor,
  buildLlmsTxt,
  buildRobots,
  buildSitemap,
  menuJsonLd,
  openingHoursSpecification,
  restaurantJsonLd,
  safePath,
} from "../src";
import { hours, lunch, menu, site } from "./fixtures";

const base = "https://meri.example.com";

describe("sitemap and robots", () => {
  it("lists each language with hreflang alternates", () => {
    const entries = buildSitemap({
      baseUrl: base,
      defaultLang: "et",
      routes: [{ paths: { et: "/menu", en: "/en/menu" } }],
    });
    expect(entries.map((e) => e.url)).toEqual([`${base}/menu`, `${base}/en/menu`]);
    expect(entries[0]?.alternates.languages).toEqual({
      et: `${base}/menu`,
      en: `${base}/en/menu`,
      "x-default": `${base}/menu`,
    });
  });

  it("blocks everything for a demo site", () => {
    expect(buildRobots({ baseUrl: base, noindex: true })).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
    expect(buildRobots({ baseUrl: base }).sitemap).toBe(`${base}/sitemap.xml`);
  });

  it("writes the same URL in the canonical and the sitemap, also for the home page", () => {
    // Next.js drops the slash of a bare origin in `<link rel="canonical">`, so both must too.
    const paths = { et: "/", en: "/en" } as const;
    const entries = buildSitemap({ baseUrl: base, defaultLang: "et", routes: [{ paths }] });
    for (const lang of ["et", "en"] as const) {
      const canonical = alternatesFor(base, paths, lang, "et").canonical;
      expect(entries.find((e) => e.url === canonical)).toBeDefined();
    }
    expect(entries.map((e) => e.url)).toEqual([base, `${base}/en`]);
    expect(entries[0]?.alternates.languages["x-default"]).toBe(base);
  });

  it("builds canonical and alternates", () => {
    expect(alternatesFor(base, { et: "/", en: "/en" }, "en", "et").canonical).toBe(`${base}/en`);
  });
});

describe("JSON-LD", () => {
  it("builds a Restaurant with hours, menu and safe sameAs", () => {
    const ld = restaurantJsonLd({ site, hours, menus: [menu], url: `${base}/` }) as Record<
      string,
      unknown
    >;
    expect(ld["@type"]).toBe("Restaurant");
    expect(ld["@id"]).toBe(`${base}/#restaurant`);
    expect(ld.acceptsReservations).toBe(true);
    expect(ld.sameAs).toEqual(["https://instagram.example.com/meri"]);
    expect((ld.hasMenu as Record<string, unknown>)["@type"]).toBe("Menu");
  });

  it("uses one @id for every language when siteUrl is given", () => {
    const ids = ["/", "/en"].map(
      (p) =>
        (restaurantJsonLd({ site, url: `${base}${p}`, siteUrl: base }) as Record<string, unknown>)[
          "@id"
        ],
    );
    expect(ids).toEqual([`${base}/#restaurant`, `${base}/#restaurant`]);
  });

  it("writes weekly hours and a closed special day", () => {
    const spec = openingHoursSpecification(hours) as Record<string, unknown>[];
    expect(spec.some((s) => s.opens === "11:00" && s.closes === "22:00")).toBe(true);
    const sunday = spec.find((s) => s.validFrom === "2026-11-22");
    expect(sunday).toMatchObject({ opens: "00:00", closes: "00:00" });
  });

  it("puts variant prices in offers", () => {
    const m = menuJsonLd(menu) as { hasMenuSection: { hasMenuItem: Record<string, unknown>[] }[] };
    const items = m.hasMenuSection[0]?.hasMenuItem ?? [];
    expect(items[0]?.suitableForDiet).toBeDefined();
    expect(Array.isArray(items[1]?.offers)).toBe(true);
  });
});

describe("llms.txt", () => {
  it("has the name, hours and lunch", () => {
    const txt = buildLlmsTxt({
      baseUrl: base,
      lang: "en",
      site,
      hours,
      menus: [menu],
      lunch,
      links: { menu: "/en/menu" },
    });
    expect(txt.startsWith("# Kohvik Meri")).toBe(true);
    expect(txt).toContain("11:00–22:00");
    expect(txt).toContain("Hernesupp");
  });

  it("formats the phone with formatPhone and marks sold-out dishes", () => {
    const offer = lunch.offer;
    if (!offer) throw new Error("fixture has no offer");
    const soldLunch = {
      ...lunch,
      offer: {
        ...offer,
        items: offer.items.map((i, n) => (n === 0 ? { ...i, sold_out: true } : i)),
      },
    };
    const input = {
      baseUrl: base,
      site: { ...site, contact: { ...site.contact, phone: "+37255550000" } },
      menus: [menu],
      lunch: soldLunch,
      links: { menu: "/menu" },
    };
    const plain = buildLlmsTxt({ ...input, lang: "en" });
    expect(plain).toContain("Phone: +37255550000");
    const en = buildLlmsTxt({ ...input, lang: "en", formatPhone: (p) => `${p} (fmt)` });
    expect(en).toContain("Phone: +37255550000 (fmt)");
    expect(en).toContain("Call: +37255550000 (fmt)");
    expect(en).toContain("- Hernesupp (sold out)");
    expect(en).toContain("Seljanka");
    expect(en).toContain(" – sold out until 16 November");
    const et = buildLlmsTxt({ ...input, lang: "et" });
    expect(et).toContain("- Hernesupp (otsas)");
    expect(et).toContain(" – otsas (taas saadaval 16. november)");
  });
});

describe("safePath", () => {
  it("only allows local paths", () => {
    expect(safePath("/menu?x=1")).toBe("/menu?x=1");
    expect(safePath("//evil.example.com")).toBe("/");
    expect(safePath("https://evil.example.com")).toBe("/");
    expect(safePath("/\\evil.example.com")).toBe("/");
    expect(safePath(undefined, "/en")).toBe("/en");
  });
});
