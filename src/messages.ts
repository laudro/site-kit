import { PACKS as GENERATED } from "./messages/index.gen";

/**
 * Language packs: fixed words, written and checked by hand, never by AI. A pack is nested JSON.
 * A leaf is a string with `{name}` placeholders, or an object keyed by `Intl.PluralRules`
 * categories. `messages()` flattens a pack to `a.b.c` keys.
 */
export type PluralForms = Partial<
  Record<"zero" | "one" | "two" | "few" | "many" | "other", string>
> & { other: string };
export type MessageValue = string | PluralForms;
export type Messages = Record<string, MessageValue>;
/** A pack or a site file: strings, plural objects or nested objects of them. */
export interface PackFile {
  [key: string]: MessageValue | PackFile;
}

const PACKS: Record<string, PackFile> = GENERATED;

/** Languages with a pack in this build. */
export const PACK_LANGS: readonly string[] = Object.keys(PACKS);

export function hasPack(lang: string): boolean {
  return Object.hasOwn(PACKS, lang);
}

const PLURAL_CATEGORIES = new Set(["zero", "one", "two", "few", "many", "other"]);

function isPlural(v: object): v is PluralForms {
  const keys = Object.keys(v);
  return keys.length > 0 && keys.every((k) => PLURAL_CATEGORIES.has(k));
}

export function flatten(file: PackFile, prefix = "", out: Messages = {}): Messages {
  for (const [k, v] of Object.entries(file)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else if (v && typeof v === "object") {
      if (isPlural(v)) out[key] = v;
      else flatten(v as PackFile, key, out);
    }
  }
  return out;
}

const flatPacks = new Map<string, Messages>();
function flatPack(lang: string): Messages {
  let m = flatPacks.get(lang);
  if (!m) {
    m = flatten(PACKS[lang] ?? {});
    flatPacks.set(lang, m);
  }
  return m;
}

const siteFiles = new Map<string, PackFile>();
let siteFilesVersion = 0;

/**
 * Register the site's own `src/messages/<lang>.json` files, read once on the server. A page word
 * then takes the site's value for every call that gives no `siteOverrides`. Replaces earlier files.
 */
export function setSiteMessages(files: Record<string, PackFile>): void {
  siteFiles.clear();
  for (const [lang, file] of Object.entries(files)) siteFiles.set(lang, file);
  siteFilesVersion += 1;
}

/** Changes whenever `setSiteMessages` runs, so caches can drop their words. */
export function siteMessagesVersion(): number {
  return siteFilesVersion;
}

/** The words of a page: the site's own key, then the pack of `lang`, then English. */
export function messages(lang: string, siteOverrides?: PackFile): Messages {
  const own = siteOverrides ?? siteFiles.get(lang);
  return {
    ...flatPack("en"),
    ...(hasPack(lang) && lang !== "en" ? flatPack(lang) : {}),
    ...(own ? flatten(own) : {}),
  };
}

export function format(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

/** A locale `Intl` knows, else English. */
export function intlLocale(lang: string): string {
  try {
    return Intl.getCanonicalLocales(lang)[0] ?? "en";
  } catch {
    return "en";
  }
}

export function pluralText(
  lang: string,
  value: MessageValue,
  n: number,
  params: Record<string, string | number> = {},
): string {
  if (typeof value === "string") return format(value, params);
  const category = new Intl.PluralRules(intlLocale(lang)).select(n);
  return format(value[category] ?? value.other, params);
}

/** Dates and the like joined for the page language ("a, b and c"). */
export function formatList(lang: string, items: string[]): string {
  // en-US adds a comma before "and". The site words never did.
  const locale = lang === "en" ? "en-GB" : intlLocale(lang);
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(items);
}

/** Does the pack of `lang` (English included) or the site's own file for it hold `key`? No English fallback. */
export function hasOwnWord(lang: string, key: string): boolean {
  if (hasPack(lang) && key in flatPack(lang)) return true;
  const own = siteFiles.get(lang);
  return !!own && key in flatten(own);
}

/** One fixed word of a page language by its key (`llms.menu`, `at`). */
export function word(
  lang: string,
  key: string,
  params: Record<string, string | number> = {},
): string {
  const v = messages(lang)[key];
  return v === undefined ? key : pluralText(lang, v, Number(params.n ?? 0), params);
}
