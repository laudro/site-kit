import { afterEach, describe, expect, it, vi } from "vitest";
import { createTokenHolder, sendWithToken } from "../src/client/form";
import { dictionary } from "../src/i18n";
import { isFormExpired, submitFailure, TOKEN_MIN_AGE_MS } from "../src/forms";

afterEach(() => vi.useRealTimers());

describe("createTokenHolder", () => {
  it("fetches nothing until warm() or get()", () => {
    const fetchTok = vi.fn(async () => ({ t: "tok", at: Date.now() }));
    createTokenHolder("/api/form-token", fetchTok);
    expect(fetchTok).not.toHaveBeenCalled();
  });

  it("warm() fetches once, even when called on every focus", async () => {
    const fetchTok = vi.fn(async () => ({ t: "tok", at: Date.now() - TOKEN_MIN_AGE_MS }));
    const h = createTokenHolder("/x", fetchTok);
    h.warm();
    h.warm();
    expect(await h.get()).toBe("tok");
    h.warm();
    expect(await h.get()).toBe("tok");
    expect(fetchTok).toHaveBeenCalledTimes(1);
  });

  it("get() fetches when the form was never touched", async () => {
    const fetchTok = vi.fn(async () => ({ t: "tok", at: Date.now() - TOKEN_MIN_AGE_MS }));
    const h = createTokenHolder("/x", fetchTok);
    expect(await h.get()).toBe("tok");
    expect(fetchTok).toHaveBeenCalledTimes(1);
  });

  it("get() is null when the fetch fails", async () => {
    const h = createTokenHolder("/x", async () => null);
    expect(await h.get()).toBeNull();
  });

  it("waits until the token is old enough", async () => {
    vi.useFakeTimers();
    const h = createTokenHolder("/x", async () => ({ t: "tok", at: Date.now() }));
    const p = h.get();
    let done = false;
    void p.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe("tok");
  });
});

const EXPIRED = {
  ok: false as const,
  status: 409,
  problem: {
    type: "https://api.laudro.app/problems/form_expired",
    title: "The form expired",
    status: 409,
  },
  fieldErrors: {},
};
const SENT = { ok: true as const, data: { id: "a7000000-0000-4000-8000-000000000001" } };

describe("form_expired", () => {
  it("form_expired fetches a fresh token and sends once more", async () => {
    vi.useFakeTimers();
    let n = 0;
    const fetchTok = vi.fn(async () => ({ t: `tok${++n}`, at: Date.now() - TOKEN_MIN_AGE_MS }));
    const h = createTokenHolder("/api/form-token", fetchTok);
    const send = vi
      .fn<(t: string) => Promise<typeof EXPIRED | typeof SENT>>()
      .mockResolvedValueOnce(EXPIRED)
      .mockResolvedValueOnce(SENT);
    const p = sendWithToken(h, send);
    // The fresh token must be old enough for the API (3 s): the retry waits for it.
    await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS);
    expect(await p).toBe(SENT);
    expect(send.mock.calls.map((c) => c[0])).toEqual(["tok1", "tok2"]);
    expect(fetchTok).toHaveBeenCalledTimes(2);
  });

  it("sends only once more: a second form_expired is returned and shows the reload message", async () => {
    let n = 0;
    const h = createTokenHolder("/x", async () => ({
      t: `tok${++n}`,
      at: Date.now() - TOKEN_MIN_AGE_MS,
    }));
    const send = vi.fn(async () => EXPIRED);
    const res = await sendWithToken(h, send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(res).toBe(EXPIRED);
    for (const lang of ["en", "et", "fi"] as const) {
      const form = dictionary(lang).form;
      expect(submitFailure(EXPIRED, form, "+372 555")).toEqual({
        errors: {},
        message: form.expired,
      });
    }
  });

  it("does not resend after another failure or a success", async () => {
    const h = createTokenHolder("/x", async () => ({
      t: "tok",
      at: Date.now() - TOKEN_MIN_AGE_MS,
    }));
    const bad = { ok: false as const, status: 422, problem: null, fieldErrors: { name: "x" } };
    const send = vi.fn(async () => bad);
    expect(await sendWithToken(h, send)).toBe(bad);
    const ok = vi.fn(async () => SENT);
    expect(await sendWithToken(h, ok)).toBe(SENT);
    expect(send).toHaveBeenCalledTimes(1);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("is null when no token could be fetched, and keeps the expired answer when the fresh one fails", async () => {
    const none = createTokenHolder("/x", async () => null);
    const send = vi.fn(async () => SENT);
    expect(await sendWithToken(none, send)).toBeNull();
    expect(send).not.toHaveBeenCalled();
    let calls = 0;
    const once = createTokenHolder("/x", async () =>
      calls++ === 0 ? { t: "tok", at: Date.now() - TOKEN_MIN_AGE_MS } : null,
    );
    const exp = vi.fn(async () => EXPIRED);
    expect(await sendWithToken(once, exp)).toBe(EXPIRED);
    expect(exp).toHaveBeenCalledTimes(1);
  });

  it("isFormExpired reads the 409 problem type, nothing else", () => {
    expect(isFormExpired(EXPIRED)).toBe(true);
    expect(isFormExpired({ status: 409, problem: { type: "about:blank" } })).toBe(false);
    expect(
      isFormExpired({ status: 400, problem: { type: "https://x/problems/form_expired" } }),
    ).toBe(false);
    expect(isFormExpired({ status: 409, code: "form_expired" })).toBe(true);
    expect(isFormExpired(SENT)).toBe(false);
  });
});
