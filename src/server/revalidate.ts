import { expandCacheTags, verifyWebhook, WebhookPayload } from "@laudrohq/sdk/next";
import { revalidateTag } from "next/cache";
import { json } from "./http";

export interface RevalidateHandlerOptions {
  /** `LAUDRO_WEBHOOK_SECRET`. Without it every call gets 503, so a missing env var is visible. */
  secret: string | undefined;
  /** `LAUDRO_SITE_ID`. When set, a payload for another site gets 403. */
  siteId?: string | undefined;
  /** Injected in tests. Default: Next.js `revalidateTag(tag, profile)`. */
  revalidate?: (tag: string) => void;
  /** Cache profile for `revalidateTag`. Default `{ expire: 0 }`: the next visit gets fresh data. */
  profile?: string | { expire?: number };
  now?: () => Date;
}

/**
 * Route handler for the backend's `content.updated` webhook. Checks the `laudro-signature` HMAC (or the legacy `rb-signature`)
 * (5 minute tolerance), then revalidates each cache tag in the payload.
 *
 * ```ts
 * // app/api/revalidate/route.ts
 * export const POST = createRevalidateHandler({ secret: process.env.LAUDRO_WEBHOOK_SECRET });
 * ```
 */
export function createRevalidateHandler(o: RevalidateHandlerOptions) {
  const profile = o.profile ?? { expire: 0 };
  const revalidate = o.revalidate ?? ((tag: string) => revalidateTag(tag, profile));
  return async function POST(req: Request): Promise<Response> {
    if (!o.secret) return json({ error: "not_configured" }, 503);
    const v = await verifyWebhook(req, o.secret, o.now?.() ?? new Date());
    if (!v.ok) return json({ error: v.reason }, 401);
    let raw: unknown;
    try {
      raw = JSON.parse(v.body);
    } catch {
      return json({ error: "bad_json" }, 400);
    }
    const parsed = WebhookPayload.safeParse(raw);
    if (!parsed.success) {
      // Unknown events are fine (forward compatible); anything else malformed is not.
      const ev = (raw as { event?: unknown } | null)?.event;
      if (typeof ev === "string" && ev !== "content.updated") return json({ ignored: ev });
      return json({ error: "bad_payload" }, 400);
    }
    if (o.siteId && parsed.data.site_id !== o.siteId) return json({ error: "wrong_site" }, 403);
    // The payload still carries rb:* tags; the SDK tags fetches with laudro:*. Revalidate both.
    const tags = expandCacheTags(parsed.data.tags);
    for (const tag of tags) revalidate(tag);
    return json({ revalidated: tags, id: parsed.data.id });
  };
}
