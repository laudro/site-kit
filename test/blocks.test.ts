import type { PageBlock } from "@laudrohq/contracts";
import { describe, expect, it } from "vitest";
import { blockCta, blockHeadingLevel, blockString, safeHref, safeImageSrc } from "../src/blocks";

const block = (o: Record<string, unknown>) => ({ type: "x", ...o }) as unknown as PageBlock;

describe("safeHref", () => {
  it.each([
    ["/menu", "/menu"],
    [" /menu ", "/menu"],
    ["#top", "#top"],
    ["https://example.com/a", "https://example.com/a"],
    ["HTTP://example.com", "HTTP://example.com"],
    ["mailto:a@example.com", "mailto:a@example.com"],
    ["tel:+3725551234", "tel:+3725551234"],
    ["//evil.example", null],
    ["/a\\b", null],
    ["javascript:alert(1)", null],
    ["data:text/html,x", null],
    ["", null],
    ["   ", null],
    ["/" + "a".repeat(2000), null],
    [42, null],
    [null, null],
  ])("%j", (input, expected) => {
    expect(safeHref(input)).toBe(expected);
  });
});

describe("safeImageSrc", () => {
  it.each([
    ["https://example.com/a.jpg", "https://example.com/a.jpg"],
    [" http://example.com/a.jpg ", "http://example.com/a.jpg"],
    ["/a.jpg", null],
    ["data:image/png;base64,x", null],
    [undefined, null],
  ])("%j", (input, expected) => {
    expect(safeImageSrc(input)).toBe(expected);
  });
});

describe("blockString", () => {
  it.each([
    [{ text: "Hi" }, "text", "Hi"],
    [{ text: "  " }, "text", null],
    [{ text: "" }, "text", null],
    [{ text: 3 }, "text", null],
    [{}, "text", null],
  ])("%j %s", (b, key, expected) => {
    expect(blockString(block(b), key)).toBe(expected);
  });
});

describe("blockHeadingLevel", () => {
  it.each([
    [{ level: 3 }, 3],
    [{ level: 4 }, 4],
    [{ level: 2 }, 2],
    [{ level: "3" }, 2],
    [{ level: 6 }, 2],
    [{}, 2],
  ])("%j", (b, expected) => {
    expect(blockHeadingLevel(block(b))).toBe(expected);
  });
});

describe("blockCta", () => {
  it.each([
    [
      { href: "/book", label: "Book" },
      { href: "/book", label: "Book", external: false },
    ],
    [
      { url: "https://example.com", text: "Go" },
      { href: "https://example.com", label: "Go", external: true },
    ],
    [{ href: "javascript:x", label: "Bad" }, null],
    [{ href: "/book" }, null],
    [{ label: "No link" }, null],
  ])("%j", (b, expected) => {
    expect(blockCta(block(b))).toEqual(expected);
  });
});
