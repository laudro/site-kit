import { describe, expect, it, vi } from "vitest";
import { focusFirst } from "../src/client/form";

const radio = (checked: boolean) => ({ checked, focus: vi.fn() });
const formWith = (el: unknown) =>
  ({ elements: { namedItem: () => el } }) as unknown as HTMLFormElement;

describe("focusFirst", () => {
  it("focuses a plain control", () => {
    const input = { focus: vi.fn() };
    focusFirst(formWith(input), { name: "x" });
    expect(input.focus).toHaveBeenCalledOnce();
  });
  it("focuses the checked radio of a RadioNodeList (no focus of its own)", () => {
    const [a, b] = [radio(false), radio(true)];
    focusFirst(formWith(Object.assign([a, b], { item: (i: number) => [a, b][i] })), { time: "x" });
    expect(b.focus).toHaveBeenCalledOnce();
    expect(a.focus).not.toHaveBeenCalled();
  });
  it("else the first radio", () => {
    const [a, b] = [radio(false), radio(false)];
    focusFirst(formWith([a, b]), { time: "x" });
    expect(a.focus).toHaveBeenCalledOnce();
    expect(b.focus).not.toHaveBeenCalled();
  });
  it("does nothing without an element or errors", () => {
    expect(() => focusFirst(formWith(null), { x: "y" })).not.toThrow();
    expect(() => focusFirst(formWith({}), {})).not.toThrow();
  });
});
