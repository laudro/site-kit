import { LaudroApiError, type LaudroClient } from "@laudrohq/sdk/next";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGuestBookingHandler, loadGuestBooking } from "../src/server";

const TOKEN = "Abc123Def456Ghi789Jkl0"; // gitleaks:allow (fake test token)

const VIEW = {
  restaurant_name: "Example",
  location_id: "00000000-0000-4000-8000-000000000002",
  location_name: "Main",
  restaurant_phone: "+372 555 0000",
  date: "2030-06-08",
  time: "19:00:00",
  party_size: 2,
  name: "Test Guest",
  note: null,
  lang: "en",
  status: "confirmed" as const,
  change_request: null,
  can_cancel: true,
  can_change: true,
  change_until: "2030-06-08T14:00:00.000Z",
};

const problem = (status: number, retryAfter?: number) =>
  new LaudroApiError(
    status,
    { type: "about:blank", title: `Error ${status}`, status, detail: "Booking not found" },
    retryAfter,
  );

function client(over: Record<string, unknown> = {}) {
  return {
    guestBooking: vi.fn(async () => VIEW),
    cancelGuestBooking: vi.fn(async () => ({ ...VIEW, status: "cancelled" })),
    changeGuestBooking: vi.fn(async () => VIEW),
    ...over,
  } as unknown as LaudroClient & Record<string, ReturnType<typeof vi.fn>>;
}

afterEach(() => vi.restoreAllMocks());

describe("loadGuestBooking", () => {
  it("returns the view and the date and time in the page language", async () => {
    const rb = client();
    const r = await loadGuestBooking(rb, TOKEN, "en");
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.view.party_size).toBe(2);
    expect(r.when).toContain("19:00");
    expect(r.when).toMatch(/June/);
    expect(rb.guestBooking).toHaveBeenCalledWith(TOKEN);
    const et = await loadGuestBooking(rb, TOKEN, "et");
    expect(et.status === "ok" && et.when).toMatch(/juuni/);
  });

  it("answers not_found for every 404 and unavailable for anything else, without throwing", async () => {
    expect(
      await loadGuestBooking(
        client({ guestBooking: vi.fn().mockRejectedValue(problem(404)) }),
        TOKEN,
        "en",
      ),
    ).toEqual({ status: "not_found" });
    for (const err of [problem(500), problem(429, 60), new Error("down")]) {
      const r = await loadGuestBooking(
        client({ guestBooking: vi.fn().mockRejectedValue(err) }),
        TOKEN,
        "en",
      );
      expect(r).toEqual({ status: "unavailable" });
    }
    expect(await loadGuestBooking(null, TOKEN, "en")).toEqual({ status: "unavailable" });
  });

  it("never logs the token", async () => {
    const spies = (["log", "warn", "error", "info"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    await loadGuestBooking(
      client({
        guestBooking: vi.fn().mockRejectedValue(new Error(`GET /guest/bookings/${TOKEN}`)),
      }),
      TOKEN,
      "en",
    );
    expect(JSON.stringify(spies.map((s) => s.mock.calls))).not.toContain(TOKEN);
  });
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3200/api/guest-booking/cancel", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", host: "localhost:3200", ...headers },
  });

describe("createGuestBookingHandler: cancel", () => {
  it("cancels with the token from the body and the visitor IP, never cached", async () => {
    const rb = client();
    const res = await createGuestBookingHandler({ client: () => rb, action: "cancel" })(
      post({ token: TOKEN }, { "x-forwarded-for": "203.0.113.9" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ status: "cancelled" });
    expect(rb.cancelGuestBooking).toHaveBeenCalledWith(TOKEN, { ip: "203.0.113.9" });
  });

  it("refuses a cross-site post, a non-JSON body, a missing or odd token and no client", async () => {
    const rb = client();
    const h = createGuestBookingHandler({ client: () => rb, action: "cancel" });
    expect((await h(post({ token: TOKEN }, { origin: "https://evil.example" }))).status).toBe(403);
    expect(
      (await h(post("a=b", { "content-type": "application/x-www-form-urlencoded" }))).status,
    ).toBe(415);
    expect((await h(post("{"))).status).toBe(400);
    expect((await h(post({}))).status).toBe(404);
    expect((await h(post({ token: "x".repeat(300) }))).status).toBe(404);
    expect(rb.cancelGuestBooking).not.toHaveBeenCalled();
    const none = createGuestBookingHandler({ client: () => null, action: "cancel" });
    expect((await none(post({ token: TOKEN }))).status).toBe(503);
  });

  it("maps 404, 409 and 429 and keeps the token out of the response", async () => {
    for (const [status, retryAfter] of [[404], [409], [429, 3600]] as const) {
      const rb = client({
        cancelGuestBooking: vi.fn().mockRejectedValue(problem(status, retryAfter)),
      });
      const res = await createGuestBookingHandler({ client: () => rb, action: "cancel" })(
        post({ token: TOKEN }),
      );
      expect(res.status).toBe(status);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
      if (status === 429) expect(res.headers.get("retry-after")).toBe("3600");
      expect(await res.text()).not.toContain(TOKEN);
    }
  });

  it("answers 502 without the token when the API cannot be reached", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const rb = client({
      cancelGuestBooking: vi
        .fn()
        .mockRejectedValue(new Error(`POST /guest/bookings/${TOKEN}/cancel`)),
    });
    const res = await createGuestBookingHandler({ client: () => rb, action: "cancel" })(
      post({ token: TOKEN }),
    );
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(TOKEN);
    expect(JSON.stringify([warn.mock.calls, error.mock.calls])).not.toContain(TOKEN);
  });
});

describe("createGuestBookingHandler: change", () => {
  const change = { token: TOKEN, date: "2030-06-08", time: "20:00", party_size: 4 };

  it("changes with date, time and party, and returns the view", async () => {
    const rb = client();
    const res = await createGuestBookingHandler({ client: () => rb, action: "change" })(
      post(change, { "x-real-ip": "203.0.113.5" }),
    );
    expect(res.status).toBe(200);
    expect(rb.changeGuestBooking).toHaveBeenCalledWith(
      TOKEN,
      { date: "2030-06-08", time: "20:00", party_size: 4 },
      { ip: "203.0.113.5" },
    );
  });

  it("answers 422 with field errors for a bad change, before any API call", async () => {
    const rb = client();
    const res = await createGuestBookingHandler({ client: () => rb, action: "change" })(
      post({ ...change, party_size: 0, time: "late" }),
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { errors: { path: string }[] };
    expect(body.errors.map((e) => e.path).sort()).toEqual(["party_size", "time"]);
    expect(rb.changeGuestBooking).not.toHaveBeenCalled();
  });

  it("passes on the API's 422 (closed hours), 409 and 429 as problems", async () => {
    for (const status of [422, 409, 429]) {
      const rb = client({ changeGuestBooking: vi.fn().mockRejectedValue(problem(status, 3600)) });
      const res = await createGuestBookingHandler({ client: () => rb, action: "change" })(
        post(change),
      );
      expect(res.status).toBe(status);
      expect(await res.text()).not.toContain(TOKEN);
    }
  });
});
