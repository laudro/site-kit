import {
  GuestBookingChange,
  LaudroApiError,
  type GuestBookingView,
  type LaudroClient,
} from "@laudrohq/sdk/next";
import { fieldErrorsFromIssues, validationDetail } from "@laudrohq/contracts";
import { formatDate, formatTime } from "../format";
import type { SiteLang } from "../lang";
import { json, problem, problemType, readLimited, sameOrigin, visitorIp } from "./http";

/**
 * The guest manage link (`/booking/<token>` on the site). The token is a credential: nothing
 * here logs it, puts it in an error message or sends it anywhere but the Laudro API.
 */

export type GuestBookingResult =
  | {
      status: "ok";
      view: GuestBookingView;
      /** Date and time in the page language, for example "Saturday 8 June, 19:00". */
      when: string;
    }
  /** The same for an unknown, expired, revoked or another restaurant's token. */
  | { status: "not_found" }
  /** The API did not answer, the site is not configured or a limit was hit. */
  | { status: "unavailable" };

/**
 * Server helper for the manage page: the booking of a token. Never throws. The view is data;
 * the words around it are the site's own (no `?lang=` goes to the API).
 */
export async function loadGuestBooking(
  client: LaudroClient | null,
  token: string,
  lang: SiteLang,
): Promise<GuestBookingResult> {
  if (!client) return { status: "unavailable" };
  try {
    const view = await client.guestBooking(token);
    const when = `${formatDate(view.date, lang, true)}, ${formatTime(view.time.slice(0, 5))}`;
    return { status: "ok", view, when };
  } catch (e) {
    if (e instanceof LaudroApiError && e.status === 404) return { status: "not_found" };
    // No logging: the error of a failed call can name the URL, and the URL holds the token.
    return { status: "unavailable" };
  }
}

export interface GuestBookingHandlerOptions {
  client: () => LaudroClient | null;
  action: "cancel" | "change";
  /** API base URL for problem `type` links. Default: `LAUDRO_API_URL`. */
  apiUrl?: string;
}

const TOKEN_MAX = 128;

/**
 * Route handler for the cancel and the change of a guest booking. The page posts JSON with
 * `token` (and, for a change, `date`, `time` and `party_size`). A GET never reaches the API:
 * the handler only answers POST.
 *
 * ```ts
 * // app/api/guest-booking/cancel/route.ts
 * export const POST = createGuestBookingHandler({ client: getLaudro, action: "cancel" });
 * ```
 */
export function createGuestBookingHandler(o: GuestBookingHandlerOptions) {
  return async function POST(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem(403, "Cross-site form post");
    if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
      return problem(415, "Send JSON");
    }
    const rb = o.client();
    if (!rb) return problem(503, "Site is not configured");
    const text = await readLimited(req, 4 * 1024);
    if (text === null) return problem(413, "Body too large");
    let body: Record<string, unknown>;
    try {
      const raw: unknown = JSON.parse(text);
      body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    } catch {
      return problem(400, "Invalid JSON");
    }
    const token = body.token;
    // The same answer as the API gives an unknown token.
    if (typeof token !== "string" || token.length === 0 || token.length > TOKEN_MAX) {
      return notFound(o.apiUrl);
    }
    const ip = visitorIp(req);
    const opts = ip ? { ip } : {};
    try {
      if (o.action === "cancel") return json(await rb.cancelGuestBooking(token, opts));
      const parsed = GuestBookingChange.safeParse(body);
      if (!parsed.success) {
        const errors = fieldErrorsFromIssues(parsed.error.issues);
        return problem(422, "Invalid input", {
          type: problemType("validation", o.apiUrl),
          detail: validationDetail(errors),
          errors,
        });
      }
      return json(await rb.changeGuestBooking(token, parsed.data, opts));
    } catch (e) {
      return failure(e);
    }
  };
}

function notFound(apiUrl?: string): Response {
  return problem(404, "Not found", {
    type: problemType("not_found", apiUrl),
    detail: "Booking not found",
  });
}

/** The API's problem as is (404, 409, 422, 429 with Retry-After); anything else is a 502. */
function failure(e: unknown): Response {
  if (e instanceof LaudroApiError) {
    const status = e.status >= 400 && e.status < 600 ? e.status : 502;
    const retry: Record<string, string> =
      status === 429 && e.retryAfter !== undefined ? { "retry-after": String(e.retryAfter) } : {};
    if (e.problem) {
      return json(e.problem, status, { "content-type": "application/problem+json", ...retry });
    }
    const res = problem(status, "Request failed");
    for (const [k, v] of Object.entries(retry)) res.headers.set(k, v);
    return res;
  }
  return problem(502, "Could not reach the restaurant service");
}
