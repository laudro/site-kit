import { describe, expect, it, vi } from "vitest";
import {
  createReservationSession,
  formatAlternatives,
  instantFor,
  reservationWords,
  type ReservationSend,
} from "../src/reservations";

const BODY = {
  date: "2030-06-08",
  time: "19:00",
  party_size: 2,
  name: "Test",
  email: "a@example.com",
};
const ALTS = [
  { time: "19:30", start: "2030-06-08T16:30:00.000Z" },
  { time: "20:00", start: "2030-06-08T17:00:00.000Z" },
];

describe("instantFor", () => {
  it("is false without the capability (request-only site)", () => {
    expect(instantFor(undefined)).toBe(false);
    expect(instantFor(null, 2)).toBe(false);
    expect(instantFor({}, 2)).toBe(false);
    expect(instantFor({ reservations: { instant: false, max_party: null } }, 2)).toBe(false);
  });
  it("is true when instant and no limit", () => {
    expect(instantFor({ reservations: { instant: true, max_party: null } })).toBe(true);
    expect(instantFor({ reservations: { instant: true, max_party: null } }, 40)).toBe(true);
  });
  it("respects max_party", () => {
    const loc = { reservations: { instant: true, max_party: 6 } };
    expect(instantFor(loc, 6)).toBe(true);
    expect(instantFor(loc, 7)).toBe(false);
    expect(instantFor(loc)).toBe(true);
  });
});

describe("formatAlternatives", () => {
  it("formats the instant in the restaurant timezone and the guest language", () => {
    const out = formatAlternatives(ALTS, "Europe/Tallinn", "et");
    expect(out.map((a) => a.time)).toEqual(["19:30", "20:00"]);
    expect(out.map((a) => a.label)).toEqual(["19:30", "20:00"]);
    const ny = formatAlternatives(ALTS, "America/New_York", "en");
    expect(ny[0]?.label).toBe("12:30");
  });
  it("keeps the local time for the value", () => {
    expect(formatAlternatives(ALTS, "America/New_York", "en")[0]?.time).toBe("19:30");
  });
});

describe("reservationWords", () => {
  it("has the words in each language", () => {
    for (const lang of ["en", "et", "fi"]) {
      const w = reservationWords(lang);
      expect(w.confirmed("AB12")).toContain("AB12");
      expect(w.slotTaken.length).toBeGreaterThan(0);
      expect(w.unavailable.length).toBeGreaterThan(0);
      expect(w.tooLarge.length).toBeGreaterThan(0);
      expect(w.recovering.length).toBeGreaterThan(0);
      expect(w.tryAgain.length).toBeGreaterThan(0);
      expect(w.emailRequired.length).toBeGreaterThan(0);
    }
  });
  it("never words a pending request as confirmed", () => {
    expect(reservationWords("en").tryAgain.toLowerCase()).not.toContain("confirmed");
  });
});

function session(send: ReservationSend, keys = ["k1", "k2", "k3"]) {
  let i = 0;
  return createReservationSession({
    send,
    newKey: () => keys[i++] ?? `k${i}`,
    wait: async () => undefined,
  });
}
const ok = (reference = "R-1") => ({
  status: 201,
  body: { status: "confirmed", reference, id: "i1" },
});

describe("createReservationSession", () => {
  it("confirms and returns the reference", async () => {
    const send = vi.fn<ReservationSend>(async () => ok());
    const r = await session(send).submit(BODY);
    expect(r).toEqual({ kind: "confirmed", reference: "R-1", id: "i1" });
    expect(send).toHaveBeenCalledWith(BODY, "k1");
  });

  it("keeps the key for a retry of the same body after a conflict", async () => {
    const send = vi
      .fn<ReservationSend>()
      .mockResolvedValueOnce({ status: 409, body: { error: "slot_taken", alternatives: ALTS } })
      .mockResolvedValueOnce(ok());
    const s = session(send);
    const first = await s.submit(BODY);
    expect(first).toEqual({ kind: "slot_taken", alternatives: ALTS });
    await s.submit(BODY);
    expect(send.mock.calls.map((c) => c[1])).toEqual(["k1", "k1"]);
  });

  it("uses a new key when the guest picks another time after a refusal", async () => {
    const send = vi
      .fn<ReservationSend>()
      .mockResolvedValueOnce({ status: 409, body: { error: "slot_taken", alternatives: ALTS } })
      .mockResolvedValueOnce(ok());
    const s = session(send);
    await s.submit(BODY);
    await s.submit({ ...BODY, time: "19:30" });
    expect(send.mock.calls.map((c) => c[1])).toEqual(["k1", "k2"]);
  });

  it("replays once with the same key and body when the outcome is unknown", async () => {
    const send = vi
      .fn<ReservationSend>()
      .mockResolvedValueOnce({ status: 503, body: { error: "unknown", idempotencyKey: "k1" } })
      .mockResolvedValueOnce(ok("R-9"));
    const r = await session(send).submit(BODY);
    expect(r).toEqual({ kind: "confirmed", reference: "R-9", id: "i1" });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]).toEqual([BODY, "k1"]);
  });

  it("treats a network failure as unknown and replays", async () => {
    const send = vi
      .fn<ReservationSend>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(ok());
    expect((await session(send).submit(BODY)).kind).toBe("confirmed");
  });

  it("stays unknown after a failed replay, never confirmed, and a later try replays the same request", async () => {
    const unknown = { status: 503, body: { error: "unknown", idempotencyKey: "k1" } };
    const send = vi
      .fn<ReservationSend>()
      .mockResolvedValueOnce(unknown)
      .mockResolvedValueOnce(unknown)
      .mockResolvedValueOnce(ok());
    const s = session(send);
    expect(await s.submit(BODY)).toEqual({ kind: "unknown" });
    expect(send).toHaveBeenCalledTimes(2);
    // The guest edited the form meanwhile: the held request is replayed, not a new one.
    const r = await s.submit({ ...BODY, time: "21:00" });
    expect(r.kind).toBe("confirmed");
    expect(send.mock.calls[2]).toEqual([BODY, "k1"]);
  });

  it("falls back to the request form when instant booking is unavailable or the party is too large", async () => {
    const un = vi.fn<ReservationSend>(async () => ({
      status: 409,
      body: { error: "unavailable" },
    }));
    expect(await session(un).submit(BODY)).toEqual({ kind: "fallback", reason: "unavailable" });
    const big = vi.fn<ReservationSend>(async () => ({ status: 422, body: { error: "too_large" } }));
    expect(await session(big).submit(BODY)).toEqual({ kind: "fallback", reason: "too_large" });
  });

  it("returns field errors from a 422 problem", async () => {
    const send = vi.fn<ReservationSend>(async () => ({
      status: 422,
      body: { title: "Invalid input", errors: [{ path: "email", code: "invalid_string" }] },
    }));
    expect(await session(send).submit(BODY)).toEqual({
      kind: "invalid",
      status: 422,
      errors: [{ path: "email", code: "invalid_string" }],
    });
  });

  it("maps any other answer to a plain error", async () => {
    const send = vi.fn<ReservationSend>(async () => ({ status: 429, body: {} }));
    expect(await session(send).submit(BODY)).toEqual({ kind: "error", status: 429 });
  });

  it("a reservation that gets form_expired retries once with the same key", async () => {
    const expired = {
      status: 409,
      body: {
        type: "https://api.laudro.app/problems/form_expired",
        title: "The form expired",
        status: 409,
      },
    };
    const send = vi
      .fn<ReservationSend>()
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(ok());
    const freshToken = vi.fn(async () => "fresh");
    const s = session(send);
    const r = await s.submit({ ...BODY, t: "old" }, { freshToken });
    expect(r).toEqual({ kind: "confirmed", reference: "R-1", id: "i1" });
    expect(freshToken).toHaveBeenCalledTimes(1);
    expect(send.mock.calls).toEqual([
      [{ ...BODY, t: "old" }, "k1"],
      [{ ...BODY, t: "fresh" }, "k1"],
    ]);

    // A second form_expired is not sent again: the form asks the guest to reload the page.
    const again = vi.fn<ReservationSend>(async () => expired);
    const s2 = session(again);
    expect(await s2.submit({ ...BODY, t: "old" }, { freshToken })).toEqual({
      kind: "form_expired",
    });
    expect(again.mock.calls.map((c) => c[1])).toEqual(["k1", "k1"]);
    // The guest sends the same booking again (e.g. after the message): still the same key.
    again.mockResolvedValueOnce(ok());
    await s2.submit({ ...BODY, t: "newer" });
    expect(again.mock.calls.at(-1)?.[1]).toBe("k1");
  });

  it("form_expired without a way to get a fresh token is returned at once", async () => {
    const send = vi.fn<ReservationSend>(async () => ({
      status: 409,
      body: { type: "https://api.laudro.app/problems/form_expired", title: "x", status: 409 },
    }));
    expect(await session(send).submit(BODY)).toEqual({ kind: "form_expired" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not report confirmed for a 2xx without the confirmed status", async () => {
    const send = vi.fn<ReservationSend>(async () => ({ status: 200, body: { status: "new" } }));
    expect((await session(send).submit(BODY)).kind).toBe("error");
  });
});

describe("postReservation", () => {
  it("sends the Idempotency-Key header and the JSON body", async () => {
    const { postReservation } = await import("../src/client/reservation");
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ status: "confirmed" }), { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await postReservation("/api/reservation")(BODY, "key-1");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/reservation");
    expect((init.headers as Record<string, string>)["idempotency-key"]).toBe("key-1");
    expect(JSON.parse(init.body as string)).toEqual(BODY);
    expect(r.status).toBe(201);
    vi.unstubAllGlobals();
  });
});
