import { describe, expect, it } from "vitest";
import { formatDate } from "../src/format";
import {
  hasLunchFrom,
  hasLunchOffer,
  lunchDayLabel,
  lunchEmpty,
  lunchIsToday,
  lunchServed,
} from "../src/lunch";

describe("lunchIsToday", () => {
  it.each([
    ["2026-11-18", "2026-11-18", true],
    ["2026-11-18", "2026-11-17", false],
    ["2026-11-18", undefined, false],
    ["2026-11-18", "", false],
  ])("%s vs %s", (date, today, expected) => {
    expect(lunchIsToday(date, today)).toBe(expected);
  });
});

describe("lunchDayLabel", () => {
  it.each([
    ["2026-11-18", "et", "Kolmapäev, 18.11"],
    ["2026-11-18", "en", "Wednesday, 18.11"],
    ["2026-11-22", "et", "Pühapäev, 22.11"],
  ] as const)("%s %s", (date, lang, expected) => {
    expect(lunchDayLabel(date, lang)).toBe(expected);
  });
});

describe("hasLunchOffer", () => {
  it.each([
    ["no offer", { offer: null }, false],
    ["no items", { offer: { items: [] } }, false],
    ["items", { offer: { items: [{}] } }, true],
  ])("%s", (_n, lunch, expected) => {
    expect(hasLunchOffer(lunch as never)).toBe(expected);
  });
});

describe("lunchEmpty", () => {
  it("says no lunch, with the next date when known", () => {
    const next = formatDate("2026-11-19", "et", true);
    expect(lunchEmpty({ next_date: "2026-11-19" }, "et")).toEqual({
      message: "Täna päevapakkumist pole.",
      next: `Järgmine päevapakkumine: ${next}`,
    });
  });
  it("says no lunch this week with week: true", () => {
    expect(lunchEmpty({ next_date: null }, "et", { week: true }).message).toBe(
      "Sel nädalal päevapakkumist pole.",
    );
    expect(lunchEmpty({ next_date: null }, "en", { week: true }).message).toBe(
      "No lunch this week.",
    );
  });
  it("has no next line without next_date", () => {
    expect(lunchEmpty({ next_date: null }, "et").next).toBeNull();
  });
});

describe("lunchServed", () => {
  it.each([
    [{ served_from: "11:00", served_to: "14:00" }, "et", "Kell 11:00–14:00"],
    [{ served_from: "11:00", served_to: null }, "et", null],
    [{ served_from: null, served_to: "14:00" }, "et", null],
  ] as const)("%j", (offer, lang, expected) => {
    expect(lunchServed(offer, lang)).toBe(expected);
  });
});

describe("hasLunchFrom", () => {
  const day = (date: string, has: boolean) => ({
    date,
    offer: has ? { items: [{}] } : null,
  });
  const week = {
    days: [
      day("2026-11-16", true),
      day("2026-11-17", true),
      day("2026-11-18", false),
      day("2026-11-19", true),
      day("2026-11-20", false),
      day("2026-11-21", false),
      day("2026-11-22", false),
    ],
  };
  it("is true on a weekday with later offers", () => {
    expect(hasLunchFrom(week, "2026-11-18")).toBe(true);
  });
  it("is true when the offer is on today itself", () => {
    expect(hasLunchFrom(week, "2026-11-19")).toBe(true);
  });
  it("is false on Sunday after the last offer", () => {
    expect(hasLunchFrom(week, "2026-11-22")).toBe(false);
  });
  it("is false for an empty week", () => {
    expect(hasLunchFrom({ days: [] }, "2026-11-16")).toBe(false);
  });
});
