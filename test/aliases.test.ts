import { describe, expect, it } from "vitest";
import { useLaudroForm, useRbForm } from "../src/client";

describe("deprecated aliases", () => {
  it("useRbForm is useLaudroForm", () => {
    expect(useRbForm).toBe(useLaudroForm);
  });
});
