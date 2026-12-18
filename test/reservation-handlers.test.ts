import {
  LaudroApiError,
  LaudroReservationError,
  LaudroReservationOutcomeUnknownError,
  type LaudroClient,
} from "@laudrohq/sdk/next";
import { describe, expect, it, vi } from "vitest";
import { createReservationAvailabilityHandler, createReservationHandler } from "../src/server";

const LOC = "a2000000-0000-4000-8000-000000000001";
const ALTS = [{ time: "19:30", start: "2030-06-08T16:30:00.000Z" }];
const body = (over: Record<string, unknown> = {}) => ({
  location_id: LOC,
  date: "2030-06-08",
  time: "19:00",
  party_size: 2,
  name: "Test Guest",
  email: "guest@example.com",
  lang: "en",
  t: "1.abc",
  hp: "",
  ...over,
});
const post = (
  b: unknown,
  headers: Record<string, string> = { "idempotency-key": "key-12345678" },
) =>
  new Request("http://localhost/api/reservation", {
    method: "POST",
    body: JSON.stringify(b),
    headers: { "content-type": "application/json", ...headers },
  });
const client = (create: ReturnType<typeof vi.fn>, availability = vi.fn()) =>
  ({ reservations: { create, availability } }) as unknown as LaudroClient;
const refusal = (
  code: "slot_taken" | "instant_unavailable" | "too_large" | "idempotency_mismatch",
) =>
  new LaudroReservationError(
    code === "slot_taken" ? 409 : 422,
    { type: "about:blank", title: code, status: 409 },
    code,
    code === "slot_taken" ? ALTS : [],
  );

describe("createReservationHandler", () => {
  it("passes a form_expired refusal on as the 409 problem (nothing was booked)", async () => {
    const problem = {
      type: "https://api.example.com/problems/form_expired",
      title: "The form expired",
      status: 409,
    };
    const create = vi.fn(async () => {
      throw new LaudroApiError(409, problem, undefined, problem);
    });
    const res = await createReservationHandler({ client: () => client(create) })(post(body()));
    expect(res.status).toBe(409);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toEqual(problem);
  });

  it("confirms and passes location_id, ip and the browser Idempotency-Key", async () => {
    const create = vi.fn(async () => ({ id: "i1", status: "confirmed", reference: "R-1" }));
    const POST = createReservationHandler({ client: () => client(create) });
    const res = await POST(
      post(body(), { "idempotency-key": "key-12345678", "x-real-ip": "203.0.113.5" }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ status: "confirmed", reference: "R-1", id: "i1" });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ location_id: LOC, email: "guest@example.com" }),
      { idempotencyKey: "key-12345678", ip: "203.0.113.5" },
    );
  });

  it("requires an email", async () => {
    const create = vi.fn();
    const POST = createReservationHandler({ client: () => client(create) });
    const res = await POST(post(body({ email: " " })));
    expect(res.status).toBe(422);
    expect(JSON.stringify(await res.json())).toContain("email");
    expect(create).not.toHaveBeenCalled();
  });

  it("requires the Idempotency-Key header", async () => {
    const create = vi.fn();
    const res = await createReservationHandler({ client: () => client(create) })(post(body(), {}));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers slot_taken with the alternatives", async () => {
    const create = vi.fn(async () => {
      throw refusal("slot_taken");
    });
    const res = await createReservationHandler({ client: () => client(create) })(post(body()));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "slot_taken", alternatives: ALTS });
  });

  it("maps instant_unavailable and too_large for the client", async () => {
    for (const [code, want] of [
      ["instant_unavailable", "unavailable"],
      ["too_large", "too_large"],
    ] as const) {
      const create = vi.fn(async () => {
        throw refusal(code);
      });
      const res = await createReservationHandler({ client: () => client(create) })(post(body()));
      expect(await res.json()).toEqual({ error: want });
    }
  });

  it("reports an unknown outcome with the key, as 503", async () => {
    const create = vi.fn(async () => {
      throw new LaudroReservationOutcomeUnknownError("key-12345678", 502);
    });
    const res = await createReservationHandler({ client: () => client(create) })(post(body()));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unknown", idempotencyKey: "key-12345678" });
  });

  it("keeps field errors (422 problem) and rate limits", async () => {
    const create = vi.fn(async () => {
      throw new LaudroApiError(422, { type: "about:blank", title: "Invalid input", status: 422 });
    });
    expect(
      (await createReservationHandler({ client: () => client(create) })(post(body()))).status,
    ).toBe(422);
  });

  it("does not log guest data", async () => {
    const spies = [vi.spyOn(console, "warn"), vi.spyOn(console, "error"), vi.spyOn(console, "log")];
    const create = vi.fn(async () => {
      throw new LaudroReservationOutcomeUnknownError("key-12345678");
    });
    await createReservationHandler({ client: () => client(create) })(post(body()));
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain("guest@example.com");
    vi.restoreAllMocks();
  });

  it("rejects cross-site posts and a missing client", async () => {
    const create = vi.fn();
    const cross = new Request("http://localhost/api/reservation", {
      method: "POST",
      body: JSON.stringify(body()),
      headers: {
        origin: "https://evil.example",
        host: "localhost",
        "content-type": "application/json",
      },
    });
    expect((await createReservationHandler({ client: () => client(create) })(cross)).status).toBe(
      403,
    );
    expect((await createReservationHandler({ client: () => null })(post(body()))).status).toBe(503);
  });
});

describe("createReservationAvailabilityHandler", () => {
  it("passes the query (with location_id) and is not cached", async () => {
    const availability = vi.fn(async () => ({ times: [], timezone: "Europe/Tallinn" }));
    const GET = createReservationAvailabilityHandler({
      client: () => client(vi.fn(), availability),
    });
    const res = await GET(
      new Request(
        `http://localhost/api/reservation-availability?date=2030-06-08&party_size=2&location_id=${LOC}`,
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(availability).toHaveBeenCalledWith(
      expect.objectContaining({ date: "2030-06-08", party_size: 2, location_id: LOC }),
    );
  });

  it("422 for a bad query", async () => {
    const GET = createReservationAvailabilityHandler({ client: () => client(vi.fn()) });
    const res = await GET(new Request("http://localhost/x?date=nope&party_size=2"));
    expect(res.status).toBe(422);
  });
});
