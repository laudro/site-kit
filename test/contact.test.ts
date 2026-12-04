import { describe, expect, it } from "vitest";
import { mailtoHref, telHref } from "../src/contact";

describe("telHref", () => {
  it.each([
    ["(0) 55-512 34", "tel:05551234"],
    ["+372 555 1234", "tel:+3725551234"],
    ["5551234", "tel:5551234"],
  ])("%s", (phone, expected) => {
    expect(telHref(phone)).toBe(expected);
  });
});

describe("mailtoHref", () => {
  it("prefixes the address", () => {
    expect(mailtoHref("info@example.com")).toBe("mailto:info@example.com");
  });
});
