import { describe, expect, it } from "vitest";
import { createRepeatGuard, MOBILE_QUERY, trackBody } from "../src/track";

const base = {
  name: "page_view",
  lang: "et",
  path: "/menu",
  referrer: "",
  host: "example.com",
  mobile: false,
} as const;

describe("trackBody", () => {
  it.each([
    ["plain", {}, { name: "page_view", path: "/menu", lang: "et", device: "desktop" }],
    ["mobile", { mobile: true }, { device: "mobile" }],
    ["empty path is /", { path: "" }, { path: "/" }],
    ["path cut at 300", { path: "/" + "a".repeat(400) }, { path: "/" + "a".repeat(299) }],
    [
      "external referrer host",
      { referrer: "https://google.com/search?q=x" },
      { ref: "google.com" },
    ],
    ["own host dropped", { referrer: "https://example.com/a" }, {}],
    ["bad referrer dropped", { referrer: "not a url" }, {}],
  ])("%s", (_n, over, expected) => {
    const out = trackBody({ ...base, ...over });
    expect(out).toMatchObject(expected);
    if (!("ref" in expected)) expect(out).not.toHaveProperty("ref");
  });
  it("exposes the mobile breakpoint", () => {
    expect(MOBILE_QUERY).toBe("(max-width: 767px)");
  });
});

describe("createRepeatGuard", () => {
  it("lets a key through once in a row", () => {
    const isNew = createRepeatGuard();
    expect(isNew("page_view:/menu")).toBe(true);
    expect(isNew("page_view:/menu")).toBe(false);
    expect(isNew("page_view:/book")).toBe(true);
    expect(isNew("page_view:/menu")).toBe(true);
  });
});
