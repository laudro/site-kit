import { describe, expect, it } from "vitest";
import { addIsoWeeks, isoWeek } from "../src";

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("isoWeek", () => {
  it("handles year edges", () => {
    expect(isoWeek(at("2026-12-31"), "UTC")).toBe("2026-W53");
    expect(isoWeek(at("2027-01-01"), "UTC")).toBe("2026-W53");
    expect(isoWeek(at("2027-01-04"), "UTC")).toBe("2027-W01");
    expect(isoWeek(at("2020-12-31"), "UTC")).toBe("2020-W53");
    expect(isoWeek(at("2021-01-03"), "UTC")).toBe("2020-W53");
    expect(isoWeek(at("2024-12-30"), "UTC")).toBe("2025-W01");
  });
  it("uses the calendar day in the time zone", () => {
    const d = new Date("2026-11-22T23:30:00Z"); // Sunday UTC, Monday in Tallinn
    expect(isoWeek(d, "UTC")).toBe("2026-W47");
    expect(isoWeek(d, "Europe/Tallinn")).toBe("2026-W48");
  });
});

describe("addIsoWeeks", () => {
  it("moves across 52 and 53 week years", () => {
    expect(addIsoWeeks("2026-W52", 1)).toBe("2026-W53");
    expect(addIsoWeeks("2026-W53", 1)).toBe("2027-W01");
    expect(addIsoWeeks("2025-W52", 1)).toBe("2026-W01");
    expect(addIsoWeeks("2027-W01", -1)).toBe("2026-W53");
    expect(addIsoWeeks("2026-W01", -1)).toBe("2025-W52");
    expect(addIsoWeeks("2026-W10", 0)).toBe("2026-W10");
    expect(addIsoWeeks("2026-W10", 104)).toBe("2028-W09");
  });
  it("throws on bad input", () => {
    expect(() => addIsoWeeks("2026-47", 1)).toThrow(/Invalid ISO week/);
    expect(() => addIsoWeeks("2026-W00", 1)).toThrow(/Invalid ISO week/);
    expect(() => addIsoWeeks("2025-W53", 1)).toThrow(/Invalid ISO week/);
    expect(() => addIsoWeeks("2026-W10", 1.5)).toThrow(/Invalid ISO week/);
  });
});
