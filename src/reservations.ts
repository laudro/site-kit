import type { ReservationsConfig, ReservationTime } from "@laudrohq/contracts";
import { isFormExpired } from "./forms";
import { intlLocale, messages, format } from "./messages";

/**
 * True when a guest can book this table at once (no staff step): the site or the location says
 * `reservations.instant`, and the party fits `max_party` (null means no limit). Without a
 * `partySize` only the capability is checked. A site without `reservations` is request-only.
 */
export function instantFor(
  siteOrLocation: { reservations?: ReservationsConfig | undefined } | null | undefined,
  partySize?: number,
): boolean {
  const r = siteOrLocation?.reservations;
  if (!r?.instant) return false;
  if (partySize === undefined || r.max_party === null) return true;
  return partySize <= r.max_party;
}

/**
 * Nearby free times (`slot_taken`) for buttons. `time` is the restaurant's local `HH:MM` as the
 * API sent it, to put back in the form; `label` is the instant shown in the restaurant's
 * timezone in the guest's language.
 */
export function formatAlternatives(
  alternatives: readonly ReservationTime[],
  timezone: string,
  lang: string,
): { time: string; start: string; label: string }[] {
  const f = new Intl.DateTimeFormat(intlLocale(lang), {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  });
  return alternatives.map((a) => ({
    time: a.time,
    start: a.start,
    label: f.format(new Date(a.start)),
  }));
}

export interface ReservationWords {
  submit: string;
  /** Shown only after the API confirmed the booking. */
  confirmed: (reference: string) => string;
  slotTaken: string;
  unavailable: string;
  tooLarge: string;
  recovering: string;
  tryAgain: string;
  emailRequired: string;
}

/** Fixed words of the instant reservation form, in the guest's language. */
export function reservationWords(lang: string, siteOverrides?: Parameters<typeof messages>[1]) {
  const m = messages(lang, siteOverrides);
  const t = (k: string): string => {
    const v = m[`reservation.${k}`];
    return typeof v === "string" ? v : (v?.other ?? k);
  };
  const words: ReservationWords = {
    submit: t("submit"),
    confirmed: (reference) => format(t("confirmed"), { reference }),
    slotTaken: t("slotTaken"),
    unavailable: t("unavailable"),
    tooLarge: t("tooLarge"),
    recovering: t("recovering"),
    tryAgain: t("tryAgain"),
    emailRequired: t("emailRequired"),
  };
  return words;
}

/** The answer of the site's reservation route: HTTP status and parsed JSON (null if not JSON). */
export type ReservationReply = { status: number; body: unknown };
/** Posts one reservation with its Idempotency-Key. Throws on a network failure. */
export type ReservationSend = (
  body: Record<string, unknown>,
  idempotencyKey: string,
) => Promise<ReservationReply>;

export type ReservationResult =
  | { kind: "confirmed"; reference: string; id: string }
  | { kind: "slot_taken"; alternatives: ReservationTime[] }
  | { kind: "fallback"; reason: "unavailable" | "too_large" }
  /** The outcome is still unknown after one replay: the guest may try again. Not a failure, not a booking. */
  | { kind: "unknown" }
  | { kind: "invalid"; status: number; errors: { path: string; code: string }[] }
  /** The form token was refused (409 `form_expired`), also after one fresh token: reload the page. Nothing was booked. */
  | { kind: "form_expired" }
  | { kind: "error"; status: number };

export interface ReservationSubmitOptions {
  /**
   * Gets a new form token after a `form_expired` answer. The request is then sent once more with
   * that token and the same Idempotency-Key. Without it, `form_expired` is returned at once.
   */
  freshToken?: () => Promise<string | null>;
}

export interface ReservationSessionOptions {
  send: ReservationSend;
  /** One key per form open. Default: `crypto.randomUUID()`. */
  newKey?: () => string;
  /** Called before the automatic replay of an unknown outcome. */
  onRecovering?: () => void;
  /** Pause before the replay. Default 1500 ms. */
  wait?: (ms: number) => Promise<void>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";

function classify(reply: ReservationReply): ReservationResult | "unknown" {
  const b = isRecord(reply.body) ? reply.body : {};
  if (reply.status >= 200 && reply.status < 300) {
    if (b.status === "confirmed" && typeof b.reference === "string" && typeof b.id === "string") {
      return { kind: "confirmed", reference: b.reference, id: b.id };
    }
    return { kind: "error", status: reply.status };
  }
  if (b.error === "slot_taken") {
    return {
      kind: "slot_taken",
      alternatives: Array.isArray(b.alternatives) ? (b.alternatives as ReservationTime[]) : [],
    };
  }
  if (b.error === "unavailable") return { kind: "fallback", reason: "unavailable" };
  if (b.error === "too_large") return { kind: "fallback", reason: "too_large" };
  if (b.error === "unknown") return "unknown";
  if (isFormExpired({ status: reply.status, problem: b })) return { kind: "form_expired" };
  if (reply.status === 422 && Array.isArray(b.errors) && b.errors.length > 0) {
    return { kind: "invalid", status: 422, errors: b.errors as { path: string; code: string }[] };
  }
  // A 5xx that is not one of ours (gateway, timeout): the booking may exist. Replay is safe.
  if (reply.status >= 500 && b.error === undefined && !isRecord(reply.body)) return "unknown";
  return { kind: "error", status: reply.status };
}

/** The body as text for "did the guest change it?": without the form token `t`, which is not the guest's input. */
function bodyText(body: Record<string, unknown>): string {
  const { t: _t, ...rest } = body;
  return JSON.stringify(rest);
}

/**
 * One instant-reservation attempt series for one form open. It owns the Idempotency-Key:
 * the same key and body for every retry, so a booking is never made twice. After a definite
 * refusal (nothing was booked) a changed body gets a fresh key; a new form token `t` alone is
 * not a change. An unknown outcome is replayed once on its own with the same key and body; if
 * it stays unknown, `submit` again replays that same held request, whatever the form says by
 * then. A `form_expired` answer is sent once more with a fresh token (`freshToken`) and the same
 * key. It never reports a booking unless the route said `confirmed`. Holds nothing on the server
 * while the guest types.
 */
export function createReservationSession(o: ReservationSessionOptions) {
  const newKey = o.newKey ?? (() => crypto.randomUUID());
  const wait = o.wait ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  let key = newKey();
  let lastBody: string | null = null;
  let held: { key: string; body: Record<string, unknown> } | null = null;

  async function attempt(
    body: Record<string, unknown>,
    k: string,
  ): Promise<ReservationResult | "unknown"> {
    try {
      return classify(await o.send(body, k));
    } catch {
      return "unknown";
    }
  }

  return {
    get key() {
      return key;
    },
    async submit(
      body: Record<string, unknown>,
      opts: ReservationSubmitOptions = {},
    ): Promise<ReservationResult> {
      let useBody = body;
      let useKey: string;
      if (held) {
        useBody = held.body;
        useKey = held.key;
      } else {
        const text = bodyText(body);
        if (lastBody !== null && text !== lastBody) key = newKey();
        useKey = key;
        lastBody = text;
      }
      let r = await attempt(useBody, useKey);
      if (r !== "unknown" && r.kind === "form_expired" && opts.freshToken) {
        // Nothing was booked. Once more with a fresh token and the same key.
        const t = await opts.freshToken().catch(() => null);
        if (t) {
          useBody = { ...useBody, t };
          r = await attempt(useBody, useKey);
        }
      }
      if (r === "unknown" && !held) {
        o.onRecovering?.();
        await wait(1500);
        r = await attempt(useBody, useKey);
      }
      if (r === "unknown") {
        held = { key: useKey, body: useBody };
        return { kind: "unknown" };
      }
      held = null;
      lastBody = bodyText(useBody);
      return r;
    },
  };
}
