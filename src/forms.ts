import type { Dictionary } from "./i18n";

/** Refetch the form token when it is older than this at submit (the API allows 2 h). */
export const TOKEN_MAX_AGE_MS = 90 * 60 * 1000;
/** The API drops forms sent sooner than 3 s after the token. Wait a little past that. */
export const TOKEN_MIN_AGE_MS = 3500;

/** Optional text field value: trimmed; empty or not a string becomes undefined. */
export function cleanText(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s.length ? s : undefined;
}

/** Optional integer field value: undefined when empty, NaN when not a whole number. */
export function cleanInt(v: unknown): number | undefined {
  const s = cleanText(v);
  if (s === undefined) return undefined;
  const n = Number(s);
  return Number.isInteger(n) ? n : Number.NaN;
}

/**
 * Field errors from failed client-side validation (zod-like issues). First issue per field wins:
 * empty is "required", a short phone has its own text, anything else is "invalid".
 */
export function clientFieldErrors(
  issues: { path: PropertyKey[]; code: string }[],
  body: Record<string, unknown>,
  form: Dictionary["form"],
): Record<string, string> {
  const errs: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (!key || errs[key]) continue;
    const empty = body[key] === undefined || body[key] === "";
    const short =
      issue.code === "too_small" && !empty && key in form.tooShort
        ? form.tooShort[key as keyof typeof form.tooShort]
        : undefined;
    errs[key] = empty
      ? form.required
      : (short ?? (key === "email" ? form.invalidEmail : form.invalid));
  }
  return errs;
}

/** "Sending failed" text; with the restaurant phone it asks people to call. */
export function failureMessage(form: Dictionary["form"], phone: string | null | undefined): string {
  return phone ? form.failedCall(phone) : form.failed;
}

/** API field codes (booking rules) and the form text for each. */
const FIELD_CODE_TEXT: Record<
  string,
  | "closed"
  | "outsideHours"
  | "past"
  | "tooFar"
  | "tooSoon"
  | "outOfRange"
  | "invalidDate"
  | "invalidPhone"
> = {
  closed: "closed",
  outside_hours: "outsideHours",
  past: "past",
  too_far: "tooFar",
  too_soon: "tooSoon",
  out_of_range: "outOfRange",
  invalid_date: "invalidDate",
  invalid_phone: "invalidPhone",
};

/**
 * True when the API refused the form token: 409 with problem type `.../problems/form_expired`
 * (or `code: "form_expired"`). Nothing was stored. Get a fresh token and send once more.
 */
export function isFormExpired(res: object): boolean {
  const r = res as { status?: unknown; problem?: { type?: unknown } | null; code?: unknown };
  if (r.status !== 409) return false;
  if (r.code === "form_expired") return true;
  const type = r.problem?.type;
  return typeof type === "string" && /\/form_expired$/.test(type);
}

/**
 * What to show after the site's route answered with an error: 422 with field errors marks those
 * fields, 429 says too many tries, `form_expired` (still there after the one retry with a fresh
 * token) asks to reload the page, anything else is the general failure.
 */
export function submitFailure(
  res: {
    status: number;
    fieldErrors: Record<string, unknown>;
    problem?: { type?: string; errors?: { path: string; code: string }[] } | null;
    /** A machine code, when the caller has one instead of a problem (the reservation form). */
    code?: string;
  },
  form: Dictionary["form"],
  phone: string | null | undefined,
): { errors: Record<string, string>; message: string | null } {
  if (isFormExpired(res)) return { errors: {}, message: form.expired };
  if (res.status === 422 && Object.keys(res.fieldErrors).length > 0) {
    const codes: Record<string, string> = {};
    for (const e of res.problem?.errors ?? []) codes[e.path.split(".")[0] ?? e.path] ??= e.code;
    const errors: Record<string, string> = {};
    for (const key of Object.keys(res.fieldErrors)) {
      const field = key.split(".")[0] ?? key;
      const byCode = FIELD_CODE_TEXT[codes[field] ?? ""];
      errors[field] = byCode ? form[byCode] : field === "email" ? form.invalidEmail : form.invalid;
    }
    return { errors, message: null };
  }
  if (res.status === 429) return { errors: {}, message: form.rateLimited };
  return { errors: {}, message: failureMessage(form, phone) };
}
