import type { PageBlock } from "@laudrohq/contracts";

/** http(s), mailto:, tel: or a site-relative path. Anything else (javascript:, data:) is dropped. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (v.length === 0 || v.length > 2000) return null;
  if (v.startsWith("/") && !v.startsWith("//") && !v.includes("\\")) return v;
  if (v.startsWith("#")) return v;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(v)) return v;
  return null;
}

/** Only http(s) image sources. */
export function safeImageSrc(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}

/** A non-blank string field of a page block, or null. */
export function blockString(b: PageBlock, key: string): string | null {
  const v = (b as Record<string, unknown>)[key];
  return typeof v === "string" && v.trim().length > 0 ? v : null;
}

/** Heading level of a `heading` block: 3 or 4 as given, else 2. */
export function blockHeadingLevel(b: PageBlock): 2 | 3 | 4 {
  const level = (b as { level?: unknown }).level;
  return level === 3 ? 3 : level === 4 ? 4 : 2;
}

/** Link and label of a `cta`/`button` block; null when either is missing or the link is unsafe. */
export function blockCta(b: PageBlock): { href: string; label: string; external: boolean } | null {
  const href = safeHref(blockString(b, "href") ?? blockString(b, "url"));
  const label = blockString(b, "label") ?? blockString(b, "text");
  if (!href || !label) return null;
  return { href, label, external: /^https?:\/\//i.test(href) };
}
