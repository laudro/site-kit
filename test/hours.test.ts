import { describe, expect, it } from "vitest";
import { describeOpenStatus, groupWeekly, openStatus, specialDays, weeklyPattern } from "../src";
import { hours } from "./fixtures";

describe("openStatus", () => {
  it("is open inside an interval", () => {
    const s = openStatus(hours, new Date("2026-11-16T12:00:00+02:00"));
    expect(s.open).toBe(true);
    expect(describeOpenStatus(s, "et", hours.timezone, new Date("2026-11-16T12:00:00+02:00"))).toBe(
      "Avatud kuni 22:00",
    );
  });

  it("names the next opening when closed", () => {
    const now = new Date("2026-11-16T23:00:00+02:00");
    const s = openStatus(hours, now);
    expect(s.open).toBe(false);
    expect(describeOpenStatus(s, "en", hours.timezone, now)).toBe("Opens tomorrow at 11:00");
  });

  it("names the weekday in the adessive in Estonian and the Intl weekday without a pack", () => {
    const tz = "Europe/Tallinn";
    const st = (iso: string) => ({ open: false, closes_at: null, next_opens_at: iso });
    const wed = new Date("2026-11-18T10:00:00+02:00");
    expect(describeOpenStatus(st("2026-11-21T12:00:00+02:00"), "et", tz, wed)).toBe(
      "Avame laupäeval kell 12:00",
    );
    expect(describeOpenStatus(st("2026-11-18T12:00:00+02:00"), "et", tz, wed)).toBe(
      "Avame kell 12:00",
    );
    expect(describeOpenStatus(st("2026-11-19T12:00:00+02:00"), "et", tz, wed)).toBe(
      "Avame homme kell 12:00",
    );
    expect(describeOpenStatus(st("2026-11-21T12:00:00+02:00"), "en", tz, wed)).toBe(
      "Opens Saturday at 12:00",
    );
    expect(describeOpenStatus(st("2026-11-21T12:00:00+02:00"), "de", tz, wed)).toContain("Samstag");
  });

  it("is closed after the last interval", () => {
    const now = new Date("2026-11-23T10:00:00+02:00");
    const s = openStatus(hours, now);
    expect(s).toEqual({ open: false, closes_at: null, next_opens_at: null });
  });
});

describe("weekly pattern", () => {
  it("groups equal days and keeps the special Sunday out", () => {
    const groups = groupWeekly(weeklyPattern(hours), "et");
    expect(groups[0]).toEqual({ days: "E–R", hours: "11:00–22:00" });
    expect(groups[1]?.hours).toBe("12:00–23:00");
    expect(specialDays(hours).map((d) => d.date)).toEqual(["2026-11-22"]);
  });
});
