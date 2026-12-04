import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as logic from "../src/index";
import * as client from "../src/client";
import * as server from "../src/server";

const root = join(__dirname, "..");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe("site-kit is logic only", () => {
  it("has no .tsx, .jsx or .css file in src", () => {
    const bad = walk(join(root, "src")).filter((f) => /\.(tsx|jsx|css)$/.test(f));
    expect(bad).toEqual([]);
  });

  it("exports no css from package.json", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const entries = Object.entries(pkg.exports).flatMap(([k, v]) => [
      k,
      typeof v === "string" ? v : JSON.stringify(v),
    ]);
    for (const e of entries) expect(e.endsWith(".css") || e.includes('.css"')).toBe(false);
  });

  it("does not copy css in the tsup config", () => {
    expect(readFileSync(join(root, "tsup.config.ts"), "utf8")).not.toMatch(/\.css|copyFile/);
  });

  it.each([
    ["index", logic],
    ["client", client],
    ["server", server],
  ])("%s exports no React component", (_name, mod) => {
    const comps = Object.entries(mod)
      .filter(([k, v]) => typeof v === "function" && /^[A-Z]/.test(k))
      .map(([k]) => k);
    expect(comps).toEqual([]);
  });
});
