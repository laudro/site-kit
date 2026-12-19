import { submitForm, type SubmitResult } from "@laudrohq/sdk/forms";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import {
  clientFieldErrors,
  failureMessage,
  isFormExpired,
  submitFailure,
  TOKEN_MAX_AGE_MS,
  TOKEN_MIN_AGE_MS,
} from "../forms";
import { dictionary } from "../i18n";
import type { SiteLang } from "../lang";

interface HeldToken {
  t: string;
  at: number;
}

async function fetchToken(url: string): Promise<HeldToken | null> {
  try {
    const res = await fetch(url, { cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const json = (await res.json()) as { t?: unknown };
    return typeof json.t === "string" ? { t: json.t, at: Date.now() } : null;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Holds the form token. Fetches it on `warm()`, again when it is too old, never on its own. */
export function createTokenHolder(
  url: string,
  fetchTok: (url: string) => Promise<HeldToken | null> = fetchToken,
) {
  let held: HeldToken | null = null;
  let pending: Promise<void> | null = null;
  const fresh = () => !!held && Date.now() - held.at <= TOKEN_MAX_AGE_MS;
  function warm(): void {
    if (fresh() || pending) return;
    pending = fetchTok(url).then((tok) => {
      if (tok) held = tok;
      pending = null;
    });
  }
  async function ready(): Promise<string | null> {
    if (!held) return null;
    const age = Date.now() - held.at;
    if (age < TOKEN_MIN_AGE_MS) await sleep(TOKEN_MIN_AGE_MS - age);
    return held.t;
  }
  async function get(): Promise<string | null> {
    if (pending) await pending;
    if (!fresh()) held = await fetchTok(url);
    return ready();
  }
  /** Drops the held token and fetches a new one (after a `form_expired` answer). */
  async function refresh(): Promise<string | null> {
    if (pending) await pending;
    held = await fetchTok(url);
    return ready();
  }
  return { warm, get, refresh };
}

/**
 * Sends a form with the held token. When the API answers `form_expired` (409: the token is too
 * old or signed with a key the site no longer has), it fetches one fresh token and sends once
 * more. It never sends a third time: a second `form_expired` is returned, and `submitFailure`
 * turns it into the "reload the page" message. Null when no token could be fetched.
 */
export async function sendWithToken<R extends object>(
  token: { get: () => Promise<string | null>; refresh: () => Promise<string | null> },
  send: (t: string) => Promise<R>,
): Promise<R | null> {
  const t = await token.get();
  if (!t) return null;
  const res = await send(t);
  if (!isFormExpired(res)) return res;
  const fresh = await token.refresh();
  return fresh ? send(fresh) : res;
}

/**
 * The signed form token `t`, fetched from the site's own route. The page may be cached HTML
 * hours old, so the token is never baked into the page. It is fetched lazily: `warm()` on the
 * first focus or input in the form, and `get()` (before submit) if it is still missing. A
 * visitor who never touches the form costs no request.
 */
export function useFormToken(url: string): {
  warm: () => void;
  get: () => Promise<string | null>;
  /** A new token, after the API answered `form_expired`. */
  refresh: () => Promise<string | null>;
} {
  // One holder per url; `useMemo` keeps it across renders without reading a ref.
  const h = useMemo(() => createTokenHolder(url), [url]);
  return { warm: h.warm, get: h.get, refresh: h.refresh };
}

export type FormStatus = "idle" | "sending" | "sent" | "error";

/** A zod-like schema: only `safeParse` is used, so the form stays decoupled from zod itself. */
export interface ParseSchema {
  safeParse(v: unknown):
    | { success: true }
    | {
        success: false;
        error: { issues: { path: PropertyKey[]; code: string; input?: unknown }[] };
      };
}

export interface UseLaudroFormOptions {
  action: string;
  tokenUrl: string;
  lang: SiteLang;
  schema: ParseSchema;
  /** FormData to the API body. `t` and `hp` are added. */
  build: (fd: FormData) => Record<string, unknown>;
  onSent?: (result: Extract<SubmitResult, { ok: true }>["data"]) => void;
  phone?: string | null;
}

export function useLaudroForm(o: UseLaudroFormOptions) {
  const d = dictionary(o.lang);
  const token = useFormToken(o.tokenUrl);
  const getToken = token.get;
  const refreshToken = token.refresh;
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const onSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (status === "sending") return;
      const form = e.currentTarget;
      const fd = new FormData(form);
      const body: Record<string, unknown> = {
        ...o.build(fd),
        lang: o.lang,
        hp: String(fd.get("website") ?? ""),
      };
      const local = o.schema.safeParse({ ...body, t: "0.0" });
      if (!local.success) {
        const errs = clientFieldErrors(local.error.issues, body, d.form);
        setErrors(errs);
        setMessage(null);
        setStatus("error");
        focusFirst(form, errs);
        return;
      }
      setErrors({});
      setMessage(null);
      setStatus("sending");
      // On `form_expired` it gets one fresh token and sends once more.
      const res = await sendWithToken({ get: getToken, refresh: refreshToken }, (t) =>
        submitForm(o.action, { ...body, t }),
      );
      if (!res) {
        setStatus("error");
        setMessage(failureMessage(d.form, o.phone));
        return;
      }
      if (res.ok) {
        setStatus("sent");
        o.onSent?.(res.data);
        return;
      }
      setStatus("error");
      const failure = submitFailure(res, d.form, o.phone);
      setErrors(failure.errors);
      setMessage(failure.message);
      focusFirst(form, failure.errors);
    },
    [d, getToken, o, refreshToken, status],
  );

  const reset = useCallback(() => {
    formRef.current?.reset();
    setErrors({});
    setMessage(null);
    setStatus("idle");
  }, []);

  /** Put on the `<form>` (`onFocus`, `onInput`): the first one fetches the token. */
  const warmToken = token.warm;

  return { d, status, errors, message, onSubmit, reset, formRef, warmToken };
}

/** @internal Exported for tests. */
export function focusFirst(form: HTMLFormElement, errs: Record<string, string>) {
  const first = Object.keys(errs)[0];
  if (!first) return;
  const el = form.elements.namedItem(first);
  if (!el) return;
  if ("focus" in el && typeof el.focus === "function") {
    el.focus();
    return;
  }
  // A RadioNodeList (several controls of one name) has no focus(): use the checked radio, else the first.
  const list = Array.from(el as unknown as ArrayLike<HTMLInputElement>);
  (list.find((r) => r.checked) ?? list[0])?.focus();
}

/** @deprecated Use useLaudroForm. */
export const useRbForm = useLaudroForm;
/** @deprecated Use UseLaudroFormOptions. */
export type UseRbFormOptions = UseLaudroFormOptions;
