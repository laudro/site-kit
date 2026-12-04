import type { TrackName } from "@laudrohq/contracts";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { SiteLang } from "../lang";
import { createRepeatGuard, MOBILE_QUERY, trackBody } from "../track";

const DEFAULT_URL = "/api/track";

/** Fire-and-forget counter to the site's own track route. No cookies, no ids. */
export function sendTrack(
  name: TrackName,
  lang: SiteLang,
  opts: { url?: string; path?: string } = {},
): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(
    trackBody({
      name,
      lang,
      path: opts.path ?? window.location.pathname,
      referrer: document.referrer,
      host: window.location.host,
      mobile: !!window.matchMedia?.(MOBILE_QUERY).matches,
    }),
  );
  const url = opts.url ?? DEFAULT_URL;
  try {
    if (navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) return;
  } catch {
    // fall through
  }
  void fetch(url, {
    method: "POST",
    body,
    keepalive: true,
    headers: { "content-type": "application/json" },
  }).catch(() => {});
}

/** Counts a `page_view` on every client navigation. Call it once in the layout. */
export function usePageView({
  lang,
  url,
  name = "page_view",
}: {
  lang: SiteLang;
  url?: string;
  name?: TrackName;
}): void {
  const pathname = usePathname();
  const isNew = useRef<ReturnType<typeof createRepeatGuard> | null>(null);
  useEffect(() => {
    isNew.current ??= createRepeatGuard();
    if (!isNew.current(`${name}:${pathname ?? ""}`)) return;
    sendTrack(name, lang, { ...(url ? { url } : {}), ...(pathname ? { path: pathname } : {}) });
  }, [pathname, lang, url, name]);
}
