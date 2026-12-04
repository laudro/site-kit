import { describe, expect, it } from "vitest";
import { contactPayload } from "../src/contact";

describe("contactPayload", () => {
  it("defaults required text to empty and keeps phone optional", () => {
    expect(contactPayload({})).toEqual({ name: "", email: "", phone: undefined, message: "" });
    expect(
      contactPayload({ name: "A", email: "a@example.com", phone: "1", message: "Hi" }),
    ).toEqual({ name: "A", email: "a@example.com", phone: "1", message: "Hi" });
  });
});
