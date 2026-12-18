import { describe, expect, it } from "vitest";
import { dictionary } from "../src/i18n";
import {
  cleanInt,
  cleanText,
  clientFieldErrors,
  failureMessage,
  submitFailure,
  TOKEN_MAX_AGE_MS,
  TOKEN_MIN_AGE_MS,
} from "../src/forms";

const f = dictionary("et").form;

describe("token constants", () => {
  it("keeps the API window: min 3 s, max under 2 h", () => {
    expect(TOKEN_MIN_AGE_MS).toBeGreaterThan(3000);
    expect(TOKEN_MAX_AGE_MS).toBeLessThan(2 * 60 * 60 * 1000);
  });
});

describe("cleanText", () => {
  it.each([
    ["  hi ", "hi"],
    ["", undefined],
    ["   ", undefined],
    [null, undefined],
    [undefined, undefined],
    [5, undefined],
  ])("%j", (v, expected) => {
    expect(cleanText(v)).toBe(expected);
  });
});

describe("cleanInt", () => {
  it.each([
    ["4", 4],
    [" 12 ", 12],
    ["", undefined],
    [null, undefined],
    ["1.5", Number.NaN],
    ["abc", Number.NaN],
  ])("%j", (v, expected) => {
    expect(cleanInt(v)).toBe(expected);
  });
});

describe("clientFieldErrors", () => {
  const issue = (key: string, code: string) => ({ path: [key], code });
  it.each([
    ["empty is required", [issue("name", "too_small")], { name: "" }, { name: f.required }],
    ["missing is required", [issue("name", "invalid_type")], {}, { name: f.required }],
    [
      "other is invalid",
      [issue("email", "invalid_format")],
      { email: "x" },
      { email: f.invalidEmail },
    ],
    ["short phone", [issue("phone", "too_small")], { phone: "12" }, { phone: f.tooShort.phone }],
    ["short other field", [issue("name", "too_small")], { name: "a" }, { name: f.invalid }],
    [
      "first issue per field wins",
      [issue("email", "invalid_format"), issue("email", "too_small")],
      { email: "x" },
      { email: f.invalidEmail },
    ],
    ["no path is skipped", [{ path: [], code: "custom" }], {}, {}],
  ])("%s", (_n, issues, body, expected) => {
    expect(clientFieldErrors(issues, body, f)).toEqual(expected);
  });
});

describe("failureMessage", () => {
  it("offers the phone when there is one", () => {
    expect(failureMessage(f, "+372 555")).toBe(f.failedCall("+372 555"));
    expect(failureMessage(f, null)).toBe(f.failed);
    expect(failureMessage(f, undefined)).toBe(f.failed);
  });
});

describe("booking texts", () => {
  it("exist in both languages", () => {
    for (const lang of ["et", "en"] as const) {
      const form = dictionary(lang).form;
      for (const k of [
        "closed",
        "outsideHours",
        "past",
        "tooFar",
        "tooSoon",
        "outOfRange",
        "invalidDate",
      ] as const)
        expect(form[k].length).toBeGreaterThan(3);
    }
    expect(dictionary("en").form.closed).toBe("We are closed that day.");
  });
});

function withCodes(codes: Record<string, string>) {
  return {
    status: 422,
    fieldErrors: Object.fromEntries(Object.keys(codes).map((k) => [k, "msg"])),
    problem: { errors: Object.entries(codes).map(([path, code]) => ({ path, code })) },
  };
}

describe("submitFailure", () => {
  it.each([
    [
      "422 with fields (first path segment)",
      { status: 422, fieldErrors: { "guests.0": ["x"], name: ["y"] } },
      { errors: { guests: f.invalid, name: f.invalid }, message: null },
    ],
    [
      "422 on email",
      { status: 422, fieldErrors: { email: ["x"], name: ["y"] } },
      { errors: { email: f.invalidEmail, name: f.invalid }, message: null },
    ],
    [
      "422 keeps field codes",
      withCodes({ date: "closed", time: "outside_hours", party_size: "too_far" }),
      { errors: { date: f.closed, time: f.outsideHours, party_size: f.tooFar }, message: null },
    ],
    [
      "422 every booking code",
      withCodes({ a: "past", b: "too_soon", c: "out_of_range", d: "invalid_date" }),
      {
        errors: { a: f.past, b: f.tooSoon, c: f.outOfRange, d: f.invalidDate },
        message: null,
      },
    ],
    [
      "422 unknown code on email",
      withCodes({ email: "whatever" }),
      { errors: { email: f.invalidEmail }, message: null },
    ],
    ["422 without fields", { status: 422, fieldErrors: {} }, { errors: {}, message: f.failed }],
    ["429", { status: 429, fieldErrors: {} }, { errors: {}, message: f.rateLimited }],
    [
      "409 form_expired (after the one retry)",
      { status: 409, fieldErrors: {}, problem: { type: "https://x/problems/form_expired" } },
      { errors: {}, message: f.expired },
    ],
    [
      "form_expired code from the reservation form",
      { status: 409, fieldErrors: {}, code: "form_expired" },
      { errors: {}, message: f.expired },
    ],
    ["409 other", { status: 409, fieldErrors: {} }, { errors: {}, message: f.failed }],
    ["500", { status: 500, fieldErrors: {} }, { errors: {}, message: f.failed }],
  ])("%s", (_n, res, expected) => {
    expect(submitFailure(res, f, null)).toEqual(expected);
  });
  it("uses the phone message", () => {
    expect(submitFailure({ status: 500, fieldErrors: {} }, f, "+372 555").message).toBe(
      f.failedCall("+372 555"),
    );
  });
});
