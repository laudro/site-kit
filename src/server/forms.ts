import { fieldErrorsFromIssues, validationDetail, type ZodIssueLike } from "@laudrohq/contracts";
import {
  BookingTimesQuery,
  LaudroApiError,
  LaudroReservationError,
  LaudroReservationOutcomeUnknownError,
  ReservationAvailabilityQuery,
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

export interface ReservationAvailabilityHandlerOptions {
  client: () => LaudroClient | null;
  /** API base URL for problem `type` links. Default: `LAUDRO_API_URL`. */
  apiUrl?: string;
}

/**
 * Route handler for `/api/reservation-availability?date=&party_size=&location_id=&area=`: the
 * free start times for an instant reservation, with the restaurant `timezone`. Read only,
 * never cached. Advice only: the booking checks again.
 *
 * ```ts
 * // app/api/reservation-availability/route.ts
 * export const GET = createReservationAvailabilityHandler({ client: getRb });
 * ```
 */
export function createReservationAvailabilityHandler(o: ReservationAvailabilityHandlerOptions) {
  return async function GET(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem(403, "Cross-site request");
    const rb = o.client();
    if (!rb) return problem(503, "Site is not configured");
    const q = new URL(req.url).searchParams;
    const parsed = ReservationAvailabilityQuery.safeParse({
      date: q.get("date") ?? undefined,
      party_size: q.get("party_size") ?? undefined,
      location_id: q.get("location_id") ?? undefined,
      area: q.get("area") ?? undefined,
    });
    if (!parsed.success) return zodProblem(parsed.error, o.apiUrl);
    try {
      return json(await rb.reservations.availability(parsed.data), 200, {
        "cache-control": "no-store, private",
      });
    } catch (e) {
      return apiFailure(e);
    }
  };
}

export interface ReservationHandlerOptions {
  client: () => LaudroClient | null;
  /** API base URL for problem `type` links. Default: `LAUDRO_API_URL`. */
  apiUrl?: string;
  /** Max body size in bytes. Default 16 KB. */
  maxBytes?: number;
}

const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * Route handler for an instant reservation. The browser posts JSON with an `Idempotency-Key`
 * header (one per form open, the same on every retry); the answer is a small browser-safe JSON:
 *
 * - 201 `{ status: "confirmed", reference, id }`
 * - 409 `{ error: "slot_taken", alternatives }`, the guest picks another time
 * - 409 `{ error: "unavailable" }`, instant booking is off: use the request form
 * - 422 `{ error: "too_large" }`, party too large: use the request form
 * - 503 `{ error: "unknown", idempotencyKey }`, the outcome is unknown: replay with the same key
 * - 422 problem with `errors` for fields (the email is required)
 *
 * Never logs the body: it holds names and emails.
 *
 * ```ts
 * // app/api/reservation/route.ts
 * export const POST = createReservationHandler({ client: getRb });
 * ```
 */
export function createReservationHandler(o: ReservationHandlerOptions) {
  const max = o.maxBytes ?? 16 * 1024;
  return async function POST(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem(403, "Cross-site form post");
    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return problem(415, "Send JSON");
    const key = req.headers.get("idempotency-key")?.trim() ?? "";
    if (!IDEMPOTENCY_KEY.test(key)) {
      return problem(400, "Idempotency-Key required", {
        detail: "Send an Idempotency-Key header: one id per booking attempt, the same on a retry.",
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
    const email = (body as { email?: unknown } | null)?.email;
    if (typeof email !== "string" || email.trim() === "") {
      return zodProblem(
        {
          name: "ZodError",
          issues: [
            { path: ["email"], code: "invalid_type", message: "Required", input: undefined },
          ],
        },
        o.apiUrl,
      );
    }
    const ip = visitorIp(req);
    try {
      const created = await rb.reservations.create(body as never, {
        idempotencyKey: key,
        ...(ip ? { ip } : {}),
      });
      return json({ status: "confirmed", reference: created.reference, id: created.id }, 201);
    } catch (e) {
      if (isZodError(e)) return zodProblem(e, o.apiUrl);
      if (e instanceof LaudroReservationError) {
        if (e.code === "slot_taken") {
          return json({ error: "slot_taken", alternatives: e.alternatives }, 409);
        }
        if (e.code === "instant_unavailable") return json({ error: "unavailable" }, 409);
        if (e.code === "too_large") return json({ error: "too_large" }, 422);
        return json({ error: "mismatch" }, 409);
      }
      if (e instanceof LaudroApiError) return apiFailure(e);
      // Anything else after the request left: the booking may exist. Never say it failed.
      const k = e instanceof LaudroReservationOutcomeUnknownError ? e.idempotencyKey : key;
      return json({ error: "unknown", idempotencyKey: k }, 503);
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
