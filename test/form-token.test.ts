import { afterEach, describe, expect, it, vi } from "vitest";
import { createTokenHolder } from "../src/client/form";
import { TOKEN_MIN_AGE_MS } from "../src/forms";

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
