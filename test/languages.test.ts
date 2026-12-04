import { describe, expect, it } from "vitest";
import {
  alternatesFor,
  dictionary,
  setSiteMessages,
  buildSitemap,
  localePath,
  ogLocale,
  routeMap,
  servedLangs,
  splitLocale,
  formatMoney,
} from "../src";
import { formatShortDate } from "../src/format";

const base = "https://meri.example.com";
const pages = [
  { key: "home", path: "/" },
  { key: "menu", path: "/menu" },
  { key: "book", path: "/book" },
];

describe("servedLangs", () => {
  it("serves a language with a pack or a site file, and returns the rest", () => {
    expect(
      servedLangs({ default_lang: "en", languages: ["en", "et", "ja", "sv"] }, ["sv"]),
    ).toEqual({ served: ["en", "et", "sv"], unserved: ["ja"] });
  });
  it("always serves the default language", () => {
    expect(servedLangs({ default_lang: "ja", languages: ["ja", "en"] }, []).served).toEqual([
      "ja",
      "en",
    ]);
  });
});

describe("localePath and splitLocale", () => {
  it("puts the default at the root and the others under their code", () => {
    expect(localePath("et", "/menu", "et")).toBe("/menu");
    expect(localePath("en", "/menu", "et")).toBe("/en/menu");
    expect(localePath("en", "/", "et")).toBe("/en");
    expect(localePath("fi", "/", "en")).toBe("/fi");
  });
  it("reads the language from the first segment only when it is served and not the default", () => {
    const o = { defaultLang: "en", served: ["en", "fi"] };
    expect(splitLocale("/fi/menu", o)).toEqual({ lang: "fi", path: "/menu" });
    expect(splitLocale("/fi", o)).toEqual({ lang: "fi", path: "/" });
    expect(splitLocale("/et/menu", o)).toEqual({ lang: "en", path: "/et/menu" });
    expect(splitLocale("/menu", o)).toEqual({ lang: "en", path: "/menu" });
    expect(splitLocale("/en/menu", o)).toEqual({ lang: "en", path: "/menu", redirect: "/menu" });
    expect(splitLocale("/en", o)).toEqual({ lang: "en", path: "/", redirect: "/" });
  });
});

describe("routeMap", () => {
  it("gives each page the same path in every language", () => {
    const map = routeMap({ defaultLang: "et", languages: ["et", "en"], pages });
    expect(map.paths("menu")).toEqual({ et: "/menu", en: "/en/menu" });
    expect(map.paths("home")).toEqual({ et: "/", en: "/en" });
    expect(map.path("book", "en")).toBe("/en/book");
  });
  it("has one path for a one-language site", () => {
    const map = routeMap({ defaultLang: "en", languages: ["en"], pages });
    expect(map.paths("menu")).toEqual({ en: "/menu" });
  });
});

describe("sitemap and hreflang from the site's languages", () => {
  const sitemap = (defaultLang: string, languages: string[]) => {
    const map = routeMap({ defaultLang, languages, pages });
    return buildSitemap({
      baseUrl: base,
      defaultLang,
      langs: languages,
      routes: pages.map((p) => ({ paths: map.paths(p.key) })),
    });
  };
  it("en only: one language, no /en prefix, x-default and itself", () => {
    const e = sitemap("en", ["en"]);
    expect(e.map((x) => x.url)).toEqual([base, `${base}/menu`, `${base}/book`]);
    expect(e[1]?.alternates.languages).toEqual({ en: `${base}/menu`, "x-default": `${base}/menu` });
  });
  it("et with et and en: Estonian at the root, English under /en", () => {
    const e = sitemap("et", ["et", "en"]);
    expect(e.map((x) => x.url)).toContain(`${base}/en/menu`);
    expect(e[2]?.alternates.languages).toEqual({
      et: `${base}/menu`,
      en: `${base}/en/menu`,
      "x-default": `${base}/menu`,
    });
  });
  it("en with en and fi: /fi/... and hreflang fi", () => {
    const e = sitemap("en", ["en", "fi"]);
    expect(e.map((x) => x.url)).toContain(`${base}/fi/book`);
    expect(Object.keys(e[0]?.alternates.languages ?? {})).toEqual(["en", "fi", "x-default"]);
    const alt = alternatesFor(
      base,
      routeMap({ defaultLang: "en", languages: ["en", "fi"], pages }).paths("menu"),
      "fi",
      "en",
    );
    expect(alt.canonical).toBe(`${base}/fi/menu`);
    expect(alt.languages).toEqual({
      en: `${base}/menu`,
      fi: `${base}/fi/menu`,
      "x-default": `${base}/menu`,
    });
  });
});

describe("Intl formats and og:locale", () => {
  it("keeps the et and en output, and sends other codes to Intl", () => {
    expect(formatMoney({ cents: 1250, currency: "EUR" }, "et")).toBe("12,50\u00a0€");
    expect(formatMoney({ cents: 1250, currency: "EUR" }, "en")).toBe("€12.50");
    expect(formatShortDate("2026-11-27", "et")).toBe("R 27. nov");
    expect(formatShortDate("2026-11-27", "en")).toBe("Fri 27 Nov");
    expect(formatMoney({ cents: 1250, currency: "EUR" }, "fi")).toContain("12,50");
  });
  it("writes og:locale from the page language", () => {
    expect(ogLocale("et")).toBe("et_EE");
    expect(ogLocale("en")).toBe("en_GB");
    expect(ogLocale("pt-BR")).toBe("pt_BR");
    expect(ogLocale("fi")).toBe("fi");
  });
});

describe("site message files", () => {
  it("a registered site key wins and the rest stays from the pack", () => {
    const before = dictionary("et").closedNow;
    setSiteMessages({ et: { openNow: "Köök töötab" } });
    expect(dictionary("et").openNow).toBe("Köök töötab");
    expect(dictionary("et").closedNow).toBe(before);
    setSiteMessages({});
    expect(dictionary("et").openNow).not.toBe("Köök töötab");
  });
});
