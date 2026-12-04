import { describe, expect, it } from "vitest";
import { nextTabIndex } from "../src/tabs";

describe("nextTabIndex", () => {
  it.each([
    ["ArrowRight", 0, 3, 1],
    ["ArrowRight", 2, 3, 0],
    ["ArrowLeft", 1, 3, 0],
    ["ArrowLeft", 0, 3, 2],
    ["Home", 2, 3, 0],
    ["End", 0, 3, 2],
    ["Enter", 0, 3, null],
    ["Tab", 1, 3, null],
    ["ArrowRight", 0, 0, null],
  ])("%s at %s of %s", (key, current, count, expected) => {
    expect(nextTabIndex(key, current, count)).toBe(expected);
  });
});
