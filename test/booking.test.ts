import { BookingRequestCreate } from "@laudrohq/contracts";
import { describe, expect, it } from "vitest";
import {
  bookingDays,
  bookingSummary,
  bookingDayCount,
  bookingPayload,
  bookingRequestPayload,
  bookingSlots,
  clampParty,
  initialParty,
  maxBookingDate,
  partyLimits,
} from "../src/booking";

describe("maxBookingDate", () => {
  it.each([
    ["2026-11-19", 30, "2026-12-19"],
    ["2026-12-20", 14, "2027-01-03"],
    ["2026-11-19", 0, undefined],
    ["2026-11-19", null, undefined],
    ["2026-11-19", undefined, undefined],
  ])("%s +%s", (today, ahead, expected) => {
    expect(maxBookingDate(today, ahead)).toBe(expected);
  });
});

describe("partyLimits", () => {
  it.each([
    [undefined, { min: 1, max: 20 }],
    [null, { min: 1, max: 20 }],
    [
      { min_party: 2, max_party: 8 },
      { min: 2, max: 8 },
    ],
    [{ min_party: 4 }, { min: 4, max: 20 }],
  ])("%j", (b, expected) => {
    expect(partyLimits(b as never)).toEqual(expected);
  });
});

describe("clampParty", () => {
  it.each([
    [0, 1, 8, 1],
    [5, 1, 8, 5],
    [9, 1, 8, 8],
  ])("%s in %s..%s", (n, min, max, expected) => {
    expect(clampParty(n, min, max)).toBe(expected);
  });
});

describe("initialParty", () => {
  it.each([
    [1, 20, 2],
    [4, 20, 4],
    [1, 1, 1],
    [1, 8, 2],
  ])("%s..%s", (min, max, expected) => {
    expect(initialParty(min, max)).toBe(expected);
  });
});

describe("bookingDayCount", () => {
  it.each([
    [4, undefined, 4],
    [4, 0, 1],
    [4, 1, 2],
    [4, 30, 4],
    [4, null, 4],
    [61, 60, 61],
    [60, 60, 60],
  ])("days=%s ahead=%s", (days, ahead, expected) => {
    expect(bookingDayCount(days, ahead)).toBe(expected);
  });
});

describe("bookingDays", () => {
  it("labels today, tomorrow, then weekdays, with day and month", () => {
    const days = bookingDays("2026-11-19", 4, "et");
    expect(days.map((d) => d.iso)).toEqual([
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
    ]);
    expect(days.map((d) => d.top)).toEqual(["Täna", "Homme", "L", "P"]);
    expect(days.map((d) => d.main)).toEqual(["19.11", "20.11", "21.11", "22.11"]);
  });
  it("keeps the locale's short weekday name, not uppercase", () => {
    expect(bookingDays("2026-11-19", 4, "en").map((d) => d.top)).toEqual([
      "Today",
      "Tomorrow",
      "Sat",
      "Sun",
    ]);
  });
  it("is empty for zero", () => {
    expect(bookingDays("2026-11-19", 0, "en")).toEqual([]);
  });
  it("has no closed flag without hours", () => {
    expect(bookingDays("2026-11-19", 2, "en").every((d) => d.closed === undefined)).toBe(true);
  });
  it("marks closed days from hours: booking rows first, else open; unknown days stay unflagged", () => {
    const iv = [{ opens_at: "2026-11-20T12:00:00+02:00", closes_at: "2026-11-20T22:00:00+02:00" }];
    const kind = (closed: boolean, intervals: typeof iv) => ({
      closed,
      intervals,
      special: false,
      note: null,
    });
    const day = (date: string, booking: unknown, open: unknown) =>
      ({ date, weekday: 1, holiday: null, open, kitchen: null, booking, lunch: null }) as never;
    const hours = [
      day("2026-11-19", kind(true, []), kind(false, iv)), // booking closed wins
      day("2026-11-20", null, kind(false, iv)), // no booking rows: open decides
      day("2026-11-21", null, kind(true, [])), // open closed
      day("2026-11-22", kind(false, []), null), // no intervals
    ];
    const days = bookingDays("2026-11-19", 5, "en", hours);
    expect(days.map((d) => d.closed)).toEqual([true, false, true, true, undefined]);
  });
});

describe("bookingDays notes", () => {
  const iv = [{ opens_at: "2026-11-20T12:00:00+02:00", closes_at: "2026-11-20T22:00:00+02:00" }];
  const kind = (closed: boolean, note: string | null, special: boolean) => ({
    closed,
    intervals: closed ? [] : iv,
    special,
    note,
  });
  const day = (date: string, booking: unknown, open: unknown) =>
    ({ date, weekday: 1, holiday: null, open, kitchen: null, booking, lunch: null }) as never;
  it("adds the special day note to a closed day, from the deciding kind", () => {
    const hours = [
      day("2026-11-19", kind(true, "Private event", true), kind(false, null, false)),
      day("2026-11-20", null, kind(true, "Open note", true)),
    ];
    const days = bookingDays("2026-11-19", 2, "en", hours);
    expect(days.map((d) => d.note)).toEqual(["Private event", "Open note"]);
  });
  it("adds no note to a weekly closed day or an open day", () => {
    const hours = [
      day("2026-11-19", null, kind(true, null, false)),
      day("2026-11-20", null, kind(false, "Live music", true)),
    ];
    const days = bookingDays("2026-11-19", 2, "en", hours);
    expect(days.map((d) => "note" in d)).toEqual([false, false]);
  });
});

describe("bookingDays with now", () => {
  const iv = (opens: string, closes: string) => ({
    opens,
    closes,
    opens_at: `2026-11-19T${opens}:00+02:00`,
    closes_at: `2026-11-19T${closes}:00+02:00`,
  });
  const day = (intervals: ReturnType<typeof iv>[], key: "booking" | "open" = "booking") =>
    ({
      date: "2026-11-19",
      weekday: 4,
      holiday: null,
      open: key === "open" ? { closed: false, intervals, special: false, note: null } : null,
      kitchen: null,
      booking: key === "booking" ? { closed: false, intervals, special: false, note: null } : null,
      lunch: null,
    }) as never;
  const first = (hours: unknown[], now?: string) =>
    bookingDays("2026-11-19", 2, "en", hours as never, now)[0]?.closed;
  it("closes today once every interval has ended", () => {
    const h = [day([iv("12:00", "14:00"), iv("17:00", "22:00")])];
    expect(first(h, "22:00")).toBe(true);
    expect(first(h, "23:30")).toBe(true);
    expect(first(h, "15:00")).toBe(false);
    expect(first(h, "21:59")).toBe(false);
    expect(first(h)).toBe(false);
  });
  it("uses open hours when there are no booking rows", () => {
    expect(first([day([iv("10:00", "18:00")], "open")], "19:00")).toBe(true);
  });
  it("keeps an after-midnight interval open", () => {
    expect(first([day([iv("18:00", "02:00")])], "23:30")).toBe(false);
  });
  it("does not touch later days", () => {
    const later = { ...(day([iv("10:00", "11:00")]) as object), date: "2026-11-20" };
    const out = bookingDays("2026-11-19", 2, "en", [later as never], "23:00");
    expect(out[1]?.closed).toBe(false);
  });
});

describe("bookingSummary", () => {
  it("en", () => {
    expect(bookingSummary({ date: "2026-11-27", time: "19:00", party_size: 4 }, "en")).toBe(
      "Fri 27 Nov, 19:00, 4 guests",
    );
    expect(bookingSummary({ date: "2026-11-27", time: "19:00", party_size: 1 }, "en")).toBe(
      "Fri 27 Nov, 19:00, 1 guest",
    );
  });
  it("et", () => {
    expect(bookingSummary({ date: "2026-11-27", time: "19:00", party_size: 4 }, "et")).toBe(
      "R 27. nov, 19:00, 4 inimest",
    );
    expect(bookingSummary({ date: "2026-11-27", time: "19:00", party_size: 1 }, "et")).toBe(
      "R 27. nov, 19:00, 1 inimene",
    );
  });
});

describe("bookingSlots", () => {
  it("marks the chosen and the full slots", () => {
    expect(
      bookingSlots([{ time: "18:00" }, { time: "19:00", full: true }, { time: "20:00" }], "20:00"),
    ).toEqual({
      slots: [
        { time: "18:00", disabled: false, pressed: false },
        { time: "19:00", disabled: true, pressed: false },
        { time: "20:00", disabled: false, pressed: true },
      ],
      anyFull: true,
    });
  });
  it.each([[undefined], [[]]])("no slots (%j)", (s) => {
    expect(bookingSlots(s, "")).toEqual({ slots: [], anyFull: false });
  });
});

describe("bookingPayload", () => {
  const v = { date: "2026-11-20", time: "19:00", party_size: 2, name: "A", phone: "1" };
  it("adds the location and defaults missing required text to empty", () => {
    expect(bookingPayload("loc", v)).toEqual({ location_id: "loc", ...v });
    expect(bookingPayload(undefined, { party_size: undefined })).toStrictEqual({
      date: "",
      time: "",
      party_size: undefined,
      name: "",
    });
  });
  it.each([[undefined], [""], ["   "]])("sends no phone key when the phone is %j", (phone) => {
    expect(bookingPayload("loc", { ...v, phone })).not.toHaveProperty("phone");
  });
  it("the request form also carries email and note", () => {
    expect(
      bookingRequestPayload("loc", { ...v, email: "a@example.com", note: undefined }),
    ).toStrictEqual({ location_id: "loc", ...v, email: "a@example.com" });
  });
});

describe("bookingRequestPayload against the API contract", () => {
  const base = { date: "2026-11-20", time: "19:00", party_size: 2, name: "Anna" };
  const send = (p: Record<string, unknown>) =>
    BookingRequestCreate.safeParse({ ...p, hp: "", t: "1.abc" });

  it("email only: no phone key, the API accepts it", () => {
    const p = bookingRequestPayload(undefined, { ...base, phone: "", email: "a@example.com" });
    expect(p).not.toHaveProperty("phone");
    expect(JSON.parse(JSON.stringify(p))).toStrictEqual({ ...base, email: "a@example.com" });
    expect(send(p).success).toBe(true);
  });
  it("email only, phone missing: no phone key, the API accepts it", () => {
    const p = bookingRequestPayload(undefined, { ...base, email: "a@example.com" });
    expect(p).not.toHaveProperty("phone");
    expect(send(p).success).toBe(true);
  });
  it("phone only: no email key, the API accepts it", () => {
    const p = bookingRequestPayload(undefined, { ...base, phone: "+372 5555 0000", email: "" });
    expect(p).not.toHaveProperty("email");
    expect(p).not.toHaveProperty("note");
    expect(send(p).success).toBe(true);
  });
  it("phone and email: both sent, the API accepts it", () => {
    const p = bookingRequestPayload(undefined, {
      ...base,
      phone: "+372 5555 0000",
      email: "a@example.com",
      note: "Window",
    });
    expect(p).toStrictEqual({
      ...base,
      phone: "+372 5555 0000",
      email: "a@example.com",
      note: "Window",
    });
    expect(send(p).success).toBe(true);
  });
  it("neither: the API asks for a phone or an email", () => {
    const p = bookingRequestPayload(undefined, { ...base, phone: " ", email: "", note: "" });
    expect(p).toStrictEqual(base);
    const r = send(p);
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join("."))).toEqual(["phone"]);
  });
});
