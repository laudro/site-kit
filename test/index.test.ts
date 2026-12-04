import { describe, expect, it } from "vitest";
import { jsonLdScript, localePath } from "../src";

describe("site-kit", () => {
  it("builds locale paths", () => {
    expect(localePath("et", "/menu", "et")).toBe("/menu");
    expect(localePath("en", "/menu", "et")).toBe("/en/menu");
    expect(localePath("en", "/", "et")).toBe("/en");
  });

  it("escapes < in JSON-LD", () => {
    expect(jsonLdScript({ name: "</script>" })).not.toContain("</script>");
  });
});
