import { describe, expect, it } from "vitest";
import { dictionary } from "../src/i18n";
import { submitFailure } from "../src/forms";
import { createFormHandler } from "../src/server/forms";

const f = dictionary("en").form;

describe("short phone", () => {
  it("the form route answers invalid_phone", async () => {
    const zod = Object.assign(new Error("bad"), {
      name: "ZodError",
      issues: [{ path: ["phone"], code: "too_small", message: "Too small" }],
    });
    const h = createFormHandler({
      client: () => ({ bookingRequests: { create: () => Promise.reject(zod) } }) as never,
      kind: "booking",
    });
    const res = await h(
      new Request("http://x/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    const b = await res.json();
    expect(b.errors[0].code).toBe("invalid_phone");
    expect(b.errors[0].message).toBe("Enter a valid phone number");
  });
  it("invalid_phone shows the phone text", () => {
    const r = submitFailure(
      {
        status: 422,
        fieldErrors: { phone: ["x"] },
        problem: { errors: [{ path: "phone", code: "invalid_phone" }] },
      },
      f,
      null,
    );
    expect(r.errors.phone).toBe(f.invalidPhone);
  });
});
