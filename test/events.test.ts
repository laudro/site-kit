import { describe, expect, it } from "vitest";
import { eventAvailability, eventDateParts } from "../src/events";

describe("eventDateParts", () => {
  it.each([
    ["2026-11-05", "en", { month: "Nov", day: "05" }],
    ["2026-12-24", "en", { month: "Dec", day: "24" }],
    ["2026-03-01", "et", { month: "märts", day: "01" }],
  ] as const)("%s %s", (date, lang, expected) => {
    expect(eventDateParts(date, lang)).toEqual(expected);
  });
  it("drops a trailing dot from the et short month", () => {
    expect(eventDateParts("2026-11-05", "et").month.endsWith(".")).toBe(false);
  });
});

describe("eventAvailability", () => {
  it.each([
    ["sold out", true, 5, "et", { soldOutLabel: "Välja müüdud", seatsText: null }],
    ["seats et", false, 12, "et", { soldOutLabel: null, seatsText: "12 kohta vaba" }],
    ["seats en one", false, 1, "en", { soldOutLabel: null, seatsText: "1 seat left" }],
    ["seats en many", false, 3, "en", { soldOutLabel: null, seatsText: "3 seats left" }],
    ["seats unknown", false, undefined, "en", { soldOutLabel: null, seatsText: null }],
    ["zero seats", false, 0, "en", { soldOutLabel: null, seatsText: "0 seats left" }],
  ] as const)("%s", (_n, soldOut, seats, lang, expected) => {
    expect(eventAvailability(soldOut, seats, lang)).toEqual(expected);
  });
});
