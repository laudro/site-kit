import type { TrackName } from "@laudrohq/contracts";
import type { SiteLang } from "./lang";

/** Media query that counts as a phone: `device` is "mobile" when it matches. */
export const MOBILE_QUERY = "(max-width: 767px)";

/**
 * JSON body of a track beacon. `path` is cut at 300 characters ("/" when empty); `ref` is the
 * referrer host when it is not the site's own `host`. No cookies, no ids.
 */
export function trackBody(input: {
  name: TrackName;
  lang: SiteLang;
  path: string;
  /** `document.referrer`, "" when none. */
  referrer: string;
  /** The site's own host (`location.host`). */
  host: string;
  mobile: boolean;
}): { name: TrackName; path: string; lang: SiteLang; device: "mobile" | "desktop"; ref?: string } {
  const path = input.path.slice(0, 300) || "/";
  let ref: string | undefined;
  try {
    const r = input.referrer ? new URL(input.referrer) : null;
    if (r && r.host !== input.host) ref = r.host;
  } catch {
    ref = undefined;
  }
  return {
    name: input.name,
    path,
    lang: input.lang,
    device: input.mobile ? "mobile" : "desktop",
    ...(ref ? { ref } : {}),
  };
}

/**
 * Remembers the last key and says whether a new one differs. Keeps a page view from being sent
 * twice for the same path in a row (the dev StrictMode effect runs twice).
 */
export function createRepeatGuard(): (key: string) => boolean {
  let last: string | null = null;
  return (key) => {
    if (key === last) return false;
    last = key;
    return true;
  };
}
