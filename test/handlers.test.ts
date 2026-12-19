import { createHmac } from "node:crypto";
import { createClient, LaudroApiError, type LaudroClient } from "@laudrohq/sdk/next";
import { describe, expect, it, vi } from "vitest";
import {
  createFormHandler,
  createBookingTimesHandler,
  createFormTokenHandler,
  createRevalidateHandler,
  visitorIp,
} from "../src/server";

const SECRET = "whsec_test_REPLACE_ME";
const SITE = "a3000000-0000-4000-8000-000000000001";

function signed(
  body: string,
  secret = SECRET,
  t = Math.floor(Date.now() / 1000),
  header = "laudro-signature",
) {
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("http://localhost/api/revalidate", {
    method: "POST",
    body,
    headers: { [header]: `t=${t},v1=${v1}`, "content-type": "application/json" },
  });
}

const payload = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: "evt_1",
    event: "content.updated",
    site_id: SITE,
    tags: ["laudro:menus", "laudro:menus", "laudro:pages:about"],
    at: new Date().toISOString(),
    ...over,
  });

describe("createRevalidateHandler", () => {
  it("revalidates each tag once for a good signature", async () => {
    const revalidate = vi.fn();
    const res = await createRevalidateHandler({ secret: SECRET, siteId: SITE, revalidate })(
      signed(payload()),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      revalidated: ["laudro:menus", "rb:menus", "laudro:pages:about", "rb:pages:about"],
    });
    expect(revalidate).toHaveBeenCalledTimes(4);
  });

  it("accepts the legacy rb-signature header", async () => {
    const revalidate = vi.fn();
    const res = await createRevalidateHandler({ secret: SECRET, revalidate })(
      signed(payload(), SECRET, undefined, "rb-signature"),
    );
    expect(res.status).toBe(200);
  });

  it("revalidates both tag families for an rb:-only and a laudro:-only payload", async () => {
    for (const tag of ["rb:menus", "laudro:menus"]) {
      const revalidate = vi.fn();
      const res = await createRevalidateHandler({ secret: SECRET, revalidate })(
        signed(payload({ tags: [tag] })),
      );
      expect(res.status).toBe(200);
      expect(revalidate.mock.calls.map((c) => c[0]).sort()).toEqual(["laudro:menus", "rb:menus"]);
    }
  });

  it("rejects a bad signature, an old one and a missing secret", async () => {
    const revalidate = vi.fn();
    const h = createRevalidateHandler({ secret: SECRET, revalidate });
    expect((await h(signed(payload(), "wrong"))).status).toBe(401);
    expect((await h(signed(payload(), SECRET, Math.floor(Date.now() / 1000) - 3600))).status).toBe(
      401,
    );
    expect(
      (await h(new Request("http://localhost/", { method: "POST", body: payload() }))).status,
    ).toBe(401);
    expect(
      (await createRevalidateHandler({ secret: undefined, revalidate })(signed(payload()))).status,
    ).toBe(503);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("refuses another site's payload and bad tags", async () => {
    const revalidate = vi.fn();
    const h = createRevalidateHandler({ secret: SECRET, siteId: SITE, revalidate });
    expect(
      (await h(signed(payload({ site_id: "a3000000-0000-4000-8000-000000000002" })))).status,
    ).toBe(403);
    expect((await h(signed(payload({ tags: ["../etc"] })))).status).toBe(400);
    expect((await h(signed(payload({ event: "something.else" })))).status).toBe(200);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

function fakeClient(create: (body: unknown, o: unknown) => Promise<unknown>) {
  return {
    bookingRequests: { create },
    eventRequests: { create },
    contact: { create },
  } as unknown as LaudroClient;
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3200/api/booking", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", host: "localhost:3200", ...headers },
  });

describe("createFormHandler", () => {
  // The real SDK client against a fake API: a refusal must reach the browser as the API's
  // problem with its status, never as a 201 with an id.
  const API = "https://api.example.com/v1";
  const refusal = (status: number, code: string, extra: Record<string, unknown> = {}) => ({
    type: `https://api.example.com/problems/${code}`,
    title: code,
    status,
    ...extra,
  });
  it.each([
    ["400 bad_request (honeypot, too fast)", 400, refusal(400, "bad_request")],
    ["409 form_expired", 409, refusal(409, "form_expired")],
    [
      "422 validation",
      422,
      refusal(422, "validation", {
        errors: [{ path: "email", code: "invalid_string", message: "Invalid email" }],
      }),
    ],
    ["429 rate_limited", 429, refusal(429, "rate_limited")],
  ])("passes an API refusal on as a problem, not 201: %s", async (_n, status, body) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: {
            "content-type": "application/problem+json",
            ...(status === 429 ? { "retry-after": "1" } : {}),
          },
        }),
    );
    const rb = createClient({
      apiUrl: API,
      secret: "lds_live_test",
      fetch,
      retry: { sleep: async () => undefined },
    });
    const common = { name: "Guest", email: "guest@example.com", hp: "", t: "1800000000.abc" };
    const bodies = {
      booking: { ...common, date: "2030-06-08", time: "19:00", party_size: 2 },
      event: { ...common, event_date: "2030-06-08", guests: 20, kind: "birthday" },
      contact: { ...common, message: "Hello" },
    };
    for (const kind of ["booking", "event", "contact"] as const) {
      const res = await createFormHandler({ client: () => rb, kind })(post(bodies[kind]));
      expect(res.status).toBe(status);
      expect(res.headers.get("content-type")).toBe("application/problem+json");
      const got = (await res.json()) as { type: string; id?: string };
      expect(got.type).toBe(body.type);
      expect(got.id).toBeUndefined();
    }
    warn.mockRestore();
  });

  it("answers 415 with a detail that says how to send the form", async () => {
    const create = vi.fn();
    const h = createFormHandler({ client: () => fakeClient(create), kind: "booking" });
    const res = await h(post("a=b", { "content-type": "application/x-www-form-urlencoded" }));
    expect(res.status).toBe(415);
    const body = (await res.json()) as { title: string; detail?: string };
    expect(body.title).toBe("Send JSON");
    expect(body.detail).toContain("Content-Type: application/json");
    expect(body.detail).toContain("https://developers.laudro.app/docs/sdk#forms");
    expect(create).not.toHaveBeenCalled();
  });

  it("passes the visitor IP and returns 201", async () => {
    const create = vi.fn(async () => ({
      id: "a7000000-0000-4000-8000-000000000001",
      status: "new",
    }));
    const h = createFormHandler({ client: () => fakeClient(create), kind: "booking" });
    const res = await h(post({ name: "x" }, { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalledWith(
      { name: "x" },
      { ip: "203.0.113.9", onResponse: expect.any(Function) },
    );
  });

  it("warns once on the server when the API reports a spam drop, and forwards the header", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi.fn(async (_b: unknown, o: unknown) => {
      (o as { onResponse?: (h: Headers) => void }).onResponse?.(
        new Headers({ "laudro-debug": "dropped=honeypot" }),
      );
      return { id: "a7000000-0000-4000-8000-000000000001", status: "new" };
    });
    const h = createFormHandler({ client: () => fakeClient(create), kind: "contact" });
    const res = await h(post({ name: "Secret Name" }));
    expect(res.status).toBe(201);
    expect(res.headers.get("laudro-debug")).toBe("dropped=honeypot");
    expect(warn).toHaveBeenCalledTimes(1);
    const msg = String(warn.mock.calls[0]?.[0]);
    expect(msg).toContain("dropped by spam check: honeypot");
    expect(msg).toContain("https://developers.laudro.app/docs/sdk#forms");
    expect(msg).not.toContain("Secret Name");
    warn.mockRestore();
  });

  it("puts the drop reason in the 201 body only when the API sent the header", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = "a7000000-0000-4000-8000-000000000001";
    const dropped = vi.fn(async (_b: unknown, o: unknown) => {
      (o as { onResponse?: (h: Headers) => void }).onResponse?.(
        new Headers({ "laudro-debug": "dropped=form_token_too_fast" }),
      );
      return { id, status: "new" };
    });
    const res = await createFormHandler({ client: () => fakeClient(dropped), kind: "contact" })(
      post({ name: "x" }),
    );
    expect(await res.json()).toEqual({ id, status: "new", dropped: "form_token_too_fast" });
    const plain = vi.fn(async () => ({ id, status: "new" }));
    const res2 = await createFormHandler({ client: () => fakeClient(plain), kind: "contact" })(
      post({ name: "x" }),
    );
    expect(await res2.json()).toEqual({ id, status: "new" });
    warn.mockRestore();
  });

  it("adds the rule to the log line for form_token_too_fast", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi.fn(async (_b: unknown, o: unknown) => {
      (o as { onResponse?: (h: Headers) => void }).onResponse?.(
        new Headers({ "laudro-debug": "dropped=form_token_too_fast" }),
      );
      return { id: "a7000000-0000-4000-8000-000000000001", status: "new" };
    });
    const h = createFormHandler({ client: () => fakeClient(create), kind: "contact" });
    await h(post({ name: "x" }));
    const msg = String(warn.mock.calls[0]?.[0]);
    expect(msg).toContain("form_token_too_fast: wait at least 4 s after /api/form-token");
    warn.mockRestore();
  });

  it("does not warn without the header", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi.fn(async () => ({
      id: "a7000000-0000-4000-8000-000000000001",
      status: "new",
    }));
    const h = createFormHandler({ client: () => fakeClient(create), kind: "contact" });
    await h(post({ name: "x" }));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("maps errors", async () => {
    const zod = Object.assign(new Error("bad"), {
      name: "ZodError",
      issues: [{ path: ["phone"], code: "too_small", message: "short" }],
    });
    const h1 = createFormHandler({
      client: () => fakeClient(async () => Promise.reject(zod)),
      kind: "event",
    });
    const r1 = await h1(post({}));
    expect(r1.status).toBe(422);
    const b1 = await r1.json();
    expect(b1.errors[0].path).toBe("phone");
    expect(b1.type).toBe("about:blank");
    expect(b1.detail).toBe(
      "Check the phone number. Use the international format, for example +372 5555 0000. A number without a country code is read in the restaurant's country.",
    );
    expect(b1.errors[0].code).toBe("invalid_phone");

    const h1b = createFormHandler({
      client: () => fakeClient(async () => Promise.reject(zod)),
      kind: "event",
      apiUrl: "https://api.example.com/v1/",
    });
    expect((await (await h1b(post({}))).json()).type).toBe(
      "https://api.example.com/problems/validation",
    );

    const api = new LaudroApiError(429, { type: "about:blank", title: "Too many", status: 429 });
    const h2 = createFormHandler({
      client: () => fakeClient(async () => Promise.reject(api)),
      kind: "contact",
    });
    expect((await h2(post({}))).status).toBe(429);

    const h3 = createFormHandler({
      client: () => fakeClient(async () => Promise.reject(new Error("net"))),
      kind: "booking",
    });
    expect((await h3(post({}))).status).toBe(502);
  });

  it("passes Retry-After on a 429 and logs a rate-limit line without PII", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const api = new LaudroApiError(
      429,
      { type: "about:blank", title: "Too many", status: 429 },
      42,
    );
    const h = createFormHandler({
      client: () => fakeClient(async () => Promise.reject(api)),
      kind: "contact",
    });
    const res = await h(post({ name: "Secret Name" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
    const msg = String(warn.mock.calls[0]?.[0]);
    expect(msg).toContain("[laudro] rate limited (429): retry after 42s");
    expect(msg).toContain("5 a minute and 20 a day");
    expect(msg).not.toContain("Secret");
    warn.mockRestore();
  });

  it("refuses cross-site posts, bad JSON, big bodies and a missing client", async () => {
    const create = vi.fn();
    const h = createFormHandler({
      client: () => fakeClient(create),
      kind: "booking",
      maxBytes: 100,
    });
    expect((await h(post({}, { origin: "https://evil.example.com" }))).status).toBe(403);
    expect((await h(post("{nope"))).status).toBe(400);
    expect((await h(post({ x: "y".repeat(200) }))).status).toBe(413);
    expect(
      (await createFormHandler({ client: () => null, kind: "booking" })(post({}))).status,
    ).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("prefers x-real-ip", () => {
    const req = new Request("http://localhost/", {
      headers: { "x-real-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" },
    });
    expect(visitorIp(req)).toBe("198.51.100.1");
  });

  it("issues a form token", async () => {
    const res = await createFormTokenHandler({ secret: "rbs_test_REPLACE_ME" })();
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect((await res.json()).t).toMatch(/^\d+\.[0-9a-f]{64}$/);
  });
});

describe("createBookingTimesHandler", () => {
  const D = "2026-11-28";
  const L = "a3000000-0000-4000-8000-000000000002";
  const result = {
    date: D,
    location_id: L,
    closed: false,
    note: null,
    step_minutes: 15,
    times: ["19:00"],
  };
  const get = (qs: string, headers: Record<string, string> = {}) =>
    new Request(`http://localhost:3200/api/booking-times?${qs}`, {
      headers: { host: "localhost:3200", ...headers },
    });
  const client = (times: (q: unknown) => Promise<unknown>) =>
    ({ booking: Object.assign(async () => ({}), { times }) }) as unknown as LaudroClient;

  it("passes the query to the SDK and returns JSON", async () => {
    const times = vi.fn(async () => result);
    const h = createBookingTimesHandler({ client: () => client(times) });
    const res = await h(get(`date=${D}&location_id=${L}&party_size=4`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(result);
    expect(times).toHaveBeenCalledWith({ date: D, location_id: L, party_size: 4 });
  });

  it("passes lang through, none when absent", async () => {
    const times = vi.fn(async () => result);
    const h = createBookingTimesHandler({ client: () => client(times) });
    await h(get(`date=${D}&lang=en`));
    expect(times).toHaveBeenLastCalledWith({ date: D, lang: "en" });
    await h(get(`date=${D}`));
    expect(times).toHaveBeenLastCalledWith({ date: D });
  });

  it("422 with a validation problem for a bad query, without calling the API", async () => {
    const times = vi.fn(async () => result);
    const h = createBookingTimesHandler({
      client: () => client(times),
      apiUrl: "https://api.example.com/v1",
    });
    for (const qs of ["", "date=tomorrow", `date=${D}&party_size=0`, `date=${D}&location_id=x`]) {
      const res = await h(get(qs));
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.type).toBe("https://api.example.com/problems/validation");
      expect(body.errors.length).toBeGreaterThan(0);
    }
    expect(times).not.toHaveBeenCalled();
  });

  it("503 without a client, 403 cross-site", async () => {
    expect((await createBookingTimesHandler({ client: () => null })(get(`date=${D}`))).status).toBe(
      503,
    );
    const h = createBookingTimesHandler({ client: () => client(async () => result) });
    expect((await h(get(`date=${D}`, { origin: "https://evil.example.com" }))).status).toBe(403);
  });

  it("forwards API problems and maps other failures to 502", async () => {
    const api = new LaudroApiError(422, { type: "x", title: "Closed", status: 422 });
    const h1 = createBookingTimesHandler({ client: () => client(() => Promise.reject(api)) });
    expect((await h1(get(`date=${D}`))).status).toBe(422);
    const h2 = createBookingTimesHandler({
      client: () => client(() => Promise.reject(new Error("net"))),
    });
    expect((await h2(get(`date=${D}`))).status).toBe(502);
  });
});
