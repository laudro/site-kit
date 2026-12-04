import { fieldErrorsFromIssues, validationDetail, type ZodIssueLike } from "@laudrohq/contracts";
import {
  BookingTimesQuery,
  LaudroApiError,
  signFormToken,
  TrackEvent,
  type LaudroClient,
} from "@laudrohq/sdk/next";
import { json, problem, problemType, readLimited, sameOrigin, visitorIp } from "./http";

export type FormKind = "booking" | "event" | "contact";

export interface FormHandlerOptions {
  /** Returns the server client, or null when env vars are missing (503). */
  client: () => LaudroClient | null;
  kind: FormKind;
  /** API base URL for problem `type` links. Default: `LAUDRO_API_URL`. */
  apiUrl?: string;
  /** Max body size in bytes. Default 16 KB. */
  maxBytes?: number;
}

interface ZodLikeError {
  name: string;
  issues: ZodIssueLike[];
}

function zodProblem(e: ZodLikeError, apiUrl?: string): Response {
  const errors = fieldErrorsFromIssues(e.issues);
  const detail = validationDetail(errors);
  return problem(422, "Invalid input", {
    type: problemType("validation", apiUrl),
    detail,
    errors,
  });
}

function isZodError(e: unknown): e is ZodLikeError {
  return (
    !!e &&
    typeof e === "object" &&
    (e as { name?: unknown }).name === "ZodError" &&
    Array.isArray((e as { issues?: unknown }).issues)
  );
}

/**
 * Route handler for a site form. The browser posts JSON here; this calls the API with the site
 * secret and the visitor's IP (rate limits count per IP). Never logs the body: it holds names,
 * phone numbers and messages.
 *
 * ```ts
 * // app/api/booking/route.ts
 * export const POST = createFormHandler({ client: getRb, kind: "booking" });
 * ```
 */
export function createFormHandler(o: FormHandlerOptions) {
  const max = o.maxBytes ?? 16 * 1024;
  return async function POST(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem(403, "Cross-site form post");
    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) {
      return problem(415, "Send JSON", {
        detail:
          "Send the form as JSON with Content-Type: application/json. The fields of each form are in the docs: https://developers.laudro.app/docs/sdk#forms",
      });
    }
    const rb = o.client();
    if (!rb) return problem(503, "Site is not configured");
    const text = await readLimited(req, max);
    if (text === null) return problem(413, "Body too large");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return problem(400, "Invalid JSON");
    }
    const ip = visitorIp(req);
    let debug: string | null = null;
    let dropped: string | null = null;
    const opts = {
      ...(ip ? { ip } : {}),
      // Demo sites only: the API says why it dropped the form. Logged and copied to the response.
      onResponse: (h: Headers) => {
        debug = h.get("laudro-debug");
        const m = /^dropped=([a-z_]+)$/.exec(debug ?? "");
        if (m) {
          dropped = m[1] ?? null;
          const rule =
            m[1] === "form_token_too_fast" ? ": wait at least 4 s after /api/form-token" : "";
          console.warn(
            `[laudro] request dropped by spam check: ${m[1]}${rule} (demo sites only; see https://developers.laudro.app/docs/sdk#forms)`,
          );
        }
      },
    };
    try {
      const created =
        o.kind === "booking"
          ? await rb.bookingRequests.create(body as never, opts)
          : o.kind === "event"
            ? await rb.eventRequests.create(body as never, opts)
            : await rb.contact.create(body as never, opts);
      return json(
        { id: created.id, status: created.status, ...(dropped ? { dropped } : {}) },
        201,
        debug ? { "laudro-debug": debug } : undefined,
      );
    } catch (e) {
      if (isZodError(e)) {
        return zodProblem(e, o.apiUrl);
      }
      return apiFailure(e);
    }
  };
}

function apiFailure(e: unknown): Response {
  if (e instanceof LaudroApiError) {
    const status = e.status >= 400 && e.status < 600 ? e.status : 502;
    const retry: Record<string, string> =
      status === 429 && e.retryAfter !== undefined ? { "retry-after": String(e.retryAfter) } : {};
    if (status === 429) {
      console.warn(
        `[laudro] rate limited (429): retry after ${e.retryAfter ?? "?"}s. Form posts are limited to 5 a minute and 20 a day per visitor. See https://developers.laudro.app/docs/sdk#retries`,
      );
    }
    if (e.problem) {
      return json(e.problem, status, { "content-type": "application/problem+json", ...retry });
    }
    const res = problem(status, e.message);
    for (const [k, v] of Object.entries(retry)) res.headers.set(k, v);
    return res;
  }
  return problem(502, "Could not reach the restaurant service");
}

export interface BookingTimesHandlerOptions {
  client: () => LaudroClient | null;
  /** API base URL for problem `type` links. Default: `LAUDRO_API_URL`. */
  apiUrl?: string;
}

/**
 * Route handler for `/api/booking-times?date=&location_id=&party_size=`: the start times a
 * booking is accepted for on one date. Read only; the browser never sees the site secret.
 *
 * ```ts
 * // app/api/booking-times/route.ts
 * export const GET = createBookingTimesHandler({ client: getRb });
 * ```
 */
export function createBookingTimesHandler(o: BookingTimesHandlerOptions) {
  return async function GET(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem(403, "Cross-site request");
    const rb = o.client();
    if (!rb) return problem(503, "Site is not configured");
    const q = new URL(req.url).searchParams;
    const parsed = BookingTimesQuery.safeParse({
      date: q.get("date") ?? undefined,
      location_id: q.get("location_id") ?? undefined,
      party_size: q.get("party_size") ?? undefined,
      lang: q.get("lang") ?? undefined,
    });
    if (!parsed.success) return zodProblem(parsed.error, o.apiUrl);
    try {
      return json(await rb.booking.times(parsed.data), 200);
    } catch (e) {
      return apiFailure(e);
    }
  };
}

export interface TrackHandlerOptions {
  client: () => LaudroClient | null;
}

/** Route handler for `/api/track`. Always 204, so a beacon never shows an error. */
export function createTrackHandler(o: TrackHandlerOptions) {
  return async function POST(req: Request): Promise<Response> {
    const done = new Response(null, { status: 204 });
    if (!sameOrigin(req)) return done;
    const rb = o.client();
    if (!rb) return done;
    const text = await readLimited(req, 2048).catch(() => null);
    if (!text) return done;
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return done;
    }
    const parsed = TrackEvent.safeParse(raw);
    if (!parsed.success) return done;
    const ip = visitorIp(req);
    await rb.track(parsed.data, ip ? { ip } : {});
    return done;
  };
}

export interface FormTokenHandlerOptions {
  /** The site secret (`LAUDRO_SITE_SECRET`). The token is an HMAC of the time with it. */
  secret: string | undefined;
}

/**
 * Route handler for `/api/form-token`: `{ t }`, never cached. Forms fetch it on mount because
 * a cached page may be hours old, and the API drops a token older than two hours.
 */
export function createFormTokenHandler(o: FormTokenHandlerOptions) {
  return async function GET(): Promise<Response> {
    if (!o.secret) return json({ error: "not_configured" }, 503);
    const t = await signFormToken(o.secret);
    return json({ t }, 200, { "cache-control": "no-store, private" });
  };
}
