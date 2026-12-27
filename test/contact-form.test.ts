import { ContactCreate } from "@laudrohq/contracts";
import { describe, expect, it } from "vitest";
import { contactPayload } from "../src/contact";

describe("contactPayload", () => {
  it("defaults required text to empty and keeps phone optional", () => {
    expect(contactPayload({})).toStrictEqual({ name: "", email: "", message: "" });
    expect(
      contactPayload({ name: "A", email: "a@example.com", phone: "1", message: "Hi" }),
    ).toEqual({ name: "A", email: "a@example.com", phone: "1", message: "Hi" });
  });
  it.each([[undefined], [""], ["   "]])("sends no phone key when the phone is %j", (phone) => {
    const p = contactPayload({ name: "A", email: "a@example.com", phone, message: "Hi" });
    expect(p).not.toHaveProperty("phone");
    expect(ContactCreate.safeParse({ ...p, hp: "", t: "1.abc" }).success).toBe(true);
  });
});
