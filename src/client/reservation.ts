import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { clientFieldErrors, failureMessage, submitFailure } from "../forms";
import { dictionary } from "../i18n";
import type { SiteLang } from "../lang";
import {
  createReservationSession,
  formatAlternatives,
  reservationWords,
  type ReservationSend,
} from "../reservations";
import { focusFirst, useFormToken, type ParseSchema } from "./form";

/** Posts to the site's reservation route with the Idempotency-Key header. Throws on network failure. */
export function postReservation(action: string): ReservationSend {
  return async (body, idempotencyKey) => {
    const res = await fetch(action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify(body),
    });
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    return { status: res.status, body: parsed };
  };
}

export type ReservationStatus =
  | "idle"
  | "sending"
  /** An unknown outcome is being replayed with the same key. */
  | "recovering"
  | "confirmed"
  | "slot_taken"
  /** Instant booking cannot take this one: show the request form (`fallback`). */
  | "fallback"
  /** Still unknown after the replay: offer "try again". Not confirmed. */
  | "retry"
  | "error";

export interface UseInstantReservationOptions {
  /** The site's reservation route (`createReservationHandler`). */
  action: string;
  tokenUrl: string;
  lang: SiteLang;
  /** The restaurant timezone (`timezone` of the availability answer) for the alternatives. */
  timezone: string;
  /** FormData to the reservation body (`location_id` included). `lang`, `hp` and `t` are added. */
  build: (fd: FormData) => Record<string, unknown>;
  schema?: ParseSchema;
  phone?: string | null;
}

/**
 * Instant reservation form. One Idempotency-Key per form open, reused on every retry. The guest's
 * input stays after a taken time (`alternatives` lists nearby ones). When instant booking is off
 * or the party is too large, `fallback` is `"request"`: show the request form instead. An
 * unknown outcome is replayed once with the same key and body; if still unknown, `status` is
 * `"retry"`. A `form_expired` answer is sent once more with a fresh form token and the same key;
 * if it is refused again, `message` asks the guest to reload the page. A booking is
 * `"confirmed"` only when the API said so. Nothing is held while typing.
 */
export function useInstantReservation(o: UseInstantReservationOptions) {
  const d = dictionary(o.lang);
  const words = reservationWords(o.lang);
  const token = useFormToken(o.tokenUrl);
  const getToken = token.get;
  const refreshToken = token.refresh;
  const [status, setStatus] = useState<ReservationStatus>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<ReturnType<typeof formatAlternatives>>([]);
  const [fallbackReason, setFallbackReason] = useState<"unavailable" | "too_large" | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // One key per form open: the session lives as long as the component.
  const session = useMemo(() => {
    const send = postReservation(o.action);
    return createReservationSession({ send, onRecovering: () => setStatus("recovering") });
  }, [o.action]);

  const onSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (status === "sending" || status === "recovering") return;
      const form = e.currentTarget;
      const fd = new FormData(form);
      const body: Record<string, unknown> = {
        ...o.build(fd),
        lang: o.lang,
        hp: String(fd.get("website") ?? ""),
      };
      const email = typeof body.email === "string" ? body.email.trim() : "";
      const local = o.schema?.safeParse({ ...body, t: "0.0" });
      if (!email || (local && !local.success)) {
        const errs =
          local && !local.success ? clientFieldErrors(local.error.issues, body, d.form) : {};
        if (!email) errs.email = words.emailRequired;
        setErrors(errs);
        setMessage(null);
        setStatus("error");
        focusFirst(form, errs);
        return;
      }
      setErrors({});
      setMessage(null);
      setAlternatives([]);
      setStatus("sending");
      const t = await getToken();
      if (!t) {
        setStatus("error");
        setMessage(failureMessage(d.form, o.phone));
        return;
      }
      // On `form_expired` the session gets one fresh token and sends once more with the same key.
      const r = await session.submit({ ...body, t }, { freshToken: refreshToken });
      switch (r.kind) {
        case "confirmed":
          setReference(r.reference);
          setMessage(words.confirmed(r.reference));
          setStatus("confirmed");
          return;
        case "slot_taken":
          setAlternatives(formatAlternatives(r.alternatives, o.timezone, o.lang));
          setMessage(words.slotTaken);
          setStatus("slot_taken");
          return;
        case "fallback":
          setFallbackReason(r.reason);
          setMessage(r.reason === "too_large" ? words.tooLarge : words.unavailable);
          setStatus("fallback");
          return;
        case "unknown":
          setMessage(words.tryAgain);
          setStatus("retry");
          return;
        case "invalid": {
          const fieldErrors: Record<string, unknown> = {};
          for (const err of r.errors) fieldErrors[err.path] = true;
          const failure = submitFailure(
            { status: r.status, fieldErrors, problem: { errors: r.errors } },
            d.form,
            o.phone,
          );
          setErrors(failure.errors);
          setMessage(failure.message);
          setStatus("error");
          focusFirst(form, failure.errors);
          return;
        }
        case "form_expired":
          // Still refused after one fresh token: ask the guest to reload the page.
          setMessage(
            submitFailure({ status: 409, fieldErrors: {}, code: "form_expired" }, d.form, o.phone)
              .message,
          );
          setStatus("error");
          return;
        default:
          setMessage(submitFailure({ status: r.status, fieldErrors: {} }, d.form, o.phone).message);
          setStatus("error");
      }
    },
    [d, getToken, o, refreshToken, session, status, words],
  );

  return {
    d,
    words,
    status,
    errors,
    message,
    /** Set once the booking is confirmed. */
    reference,
    /** Nearby free times after `slot_taken`; the form input is kept. */
    alternatives,
    /** `"request"` when the site should show the booking request form instead. */
    fallback: status === "fallback" ? ("request" as const) : null,
    fallbackReason,
    onSubmit,
    formRef,
    warmToken: token.warm,
  };
}
