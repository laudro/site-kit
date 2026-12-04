import { hasPack } from "./messages";

/** A language code of a site (`et`, `en`, `pt-BR`). Which ones a site serves comes from `GET /v1/site`. */
export type SiteLang = string;

/** The language fields of `GET /v1/site`. */
export interface SiteLanguages {
  default_lang: string;
  languages: readonly string[];
}

/**
 * The languages a site serves. A language of `site.languages` is served when the kit has a pack
 * for it or the site has its own messages file. The default language is always served (its words
 * fall back to English). `unserved` lists the rest, for a build warning.
 */
export function servedLangs(
  site: SiteLanguages,
  siteMessageLangs: Iterable<string>,
): { served: string[]; unserved: string[] } {
  const own = new Set(siteMessageLangs);
  const served: string[] = [];
  const unserved: string[] = [];
  for (const l of new Set([site.default_lang, ...site.languages])) {
    if (l === site.default_lang || hasPack(l) || own.has(l)) served.push(l);
    else unserved.push(l);
  }
  return { served, unserved };
}

/** The default language lives at the root, every other one under `/<code>`: `/fi/menu`. */
export function localePath(lang: SiteLang, path: string, defaultLang: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (lang === defaultLang) return clean;
  return clean === "/" ? `/${lang}` : `/${lang}${clean}`;
}

/**
 * Split a public path into language and the path without the language prefix. `/<code>/...` is a
 * language only when `code` is served and is not the default; any other path is the default
 * language. `/<default>/...` comes back with `redirect`, the same page at the root.
 */
export function splitLocale(
  pathname: string,
  site: { defaultLang: string; served: readonly string[] },
): { lang: SiteLang; path: string; redirect?: string } {
  const m = /^\/([^/]+)(\/.*)?$/.exec(pathname);
  const code = m?.[1];
  const rest = m?.[2] ?? "/";
  if (code === site.defaultLang) return { lang: code, path: rest, redirect: rest };
  if (code && site.served.includes(code)) return { lang: code, path: rest };
  return { lang: site.defaultLang, path: pathname || "/" };
}

/** One page of the route map: its key and its path (`/` is the home page). */
export interface RoutePage {
  key: string;
  path: string;
}

export interface RouteMap {
  languages: readonly string[];
  /** Public path of a page in a language. */
  path(key: string, lang: SiteLang): string;
  /** The page in every language, for the language switch and `hreflang`. */
  paths(key: string): Record<SiteLang, string>;
}

/**
 * The default route map: each page has the same path in every language; the default language is at
 * the root, the others under `/<code>/`. A site that wants translated paths replaces this map.
 */
export function routeMap(opts: {
  defaultLang: string;
  languages: readonly string[];
  pages: readonly RoutePage[];
}): RouteMap {
  const languages = [...new Set([opts.defaultLang, ...opts.languages])];
  const byKey = new Map(opts.pages.map((p) => [p.key, p.path]));
  const path = (key: string, lang: SiteLang): string => {
    const p = byKey.get(key);
    if (p === undefined) throw new Error(`Unknown page key "${key}".`);
    return localePath(lang, p, opts.defaultLang);
  };
  return {
    languages,
    path,
    paths: (key) => Object.fromEntries(languages.map((l) => [l, path(key, l)])),
  };
}

/** `og:locale` of a page language: `et` is `et_EE`, `en` is `en_GB`, `pt-BR` is `pt_BR`, `fi` stays `fi`. */
export function ogLocale(lang: SiteLang): string {
  if (lang === "et") return "et_EE";
  if (lang === "en") return "en_GB";
  return lang.replace("-", "_");
}

/** Absolute URL from a base (`https://example.com`) and a path. */
export function absoluteUrl(baseUrl: string, path: string): string {
  return new URL(path, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).toString();
}

/**
 * A path the site may redirect to: same origin, starts with one `/`, no backslash or control
 * characters. Anything else becomes `fallback`, so `?path=` can never open-redirect.
 */
export function safePath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f]/.test(value)) return fallback;
  return value;
}
