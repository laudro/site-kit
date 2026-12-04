import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dictionary, hasPack, messages, PACK_LANGS } from "../src";
import en from "../src/messages/en.json";
import et from "../src/messages/et.json";
import { PACKS } from "../src/messages/index.gen";
import golden from "./dictionary-golden.json";

type Pack = Record<string, unknown>;
const PLURAL = new Set(["zero", "one", "two", "few", "many", "other"]);

function isPlural(v: unknown): v is Record<string, string> {
  return (
    typeof v === "object" &&
    v !== null &&
    Object.keys(v).length > 0 &&
    Object.keys(v).every((k) => PLURAL.has(k))
  );
}

/** Flat map of "a.b.c" to a leaf: a string, or a plural object. */
function flat(o: Pack, prefix = ""): Record<string, string | Record<string, string>> {
  const out: Record<string, string | Record<string, string>> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string" || isPlural(v)) out[key] = v;
    else Object.assign(out, flat(v as Pack, key));
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const leafText = (v: string | Record<string, string>) =>
  typeof v === "string" ? [v] : Object.values(v);

describe("site pack parity", () => {
  const ref = flat(en);
  const other = flat(et);

  it("every English key exists in et with the same type and placeholders", () => {
    const missing = Object.keys(ref).filter((k) => !(k in other));
    expect(missing).toEqual([]);
    for (const [k, v] of Object.entries(ref)) {
      const o = other[k]!;
      expect(typeof o, k).toBe(typeof v);
      const want = new Set(leafText(v).flatMap(placeholders));
      for (const t of leafText(o)) {
        for (const p of placeholders(t)) expect(want.has(p), `${k}: {${p}}`).toBe(true);
      }
      // each plural form of et carries the same placeholders as the English `other`
      const enOther = placeholders(typeof v === "string" ? v : v.other!);
      const etOther = placeholders(typeof o === "string" ? o : o.other!);
      expect(etOther, k).toEqual(enOther);
    }
  });

  it.each(Object.keys(PACKS).filter((l) => l !== "en"))("%s follows the key rules", (lang) => {
    const pack = flat(PACKS[lang as keyof typeof PACKS] as Pack);
    const bad: string[] = [];
    for (const [k, v] of Object.entries(pack)) {
      const e = ref[k];
      if (!e) {
        bad.push(`${k}: key English lacks`);
        continue;
      }
      if (typeof v !== "string") {
        const cats = Object.keys(v);
        if (!cats.includes("other")) bad.push(`${k}: no other`);
      }
      if (leafText(v).some((s) => s.trim() === "")) bad.push(`${k}: empty`);
      const want = new Set(leafText(e).flatMap(placeholders));
      for (const t of leafText(v))
        for (const p of placeholders(t)) if (!want.has(p)) bad.push(`${k}: {${p}}`);
    }
    expect(bad).toEqual([]);
  });

  it("et has no key that en lacks", () => {
    expect(Object.keys(other).filter((k) => !(k in ref))).toEqual([]);
  });

  it("holds the 14 allergens and the 14 holidays", () => {
    expect(Object.keys(flat(en)).filter((k) => k.startsWith("allergenShort.")).length).toBe(14);
    expect(Object.keys(flat(en)).filter((k) => k.startsWith("allergenNames.")).length).toBe(14);
    expect(Object.keys(flat(en)).filter((k) => k.startsWith("holidayNames.")).length).toBe(14);
  });
});

describe("messages()", () => {
  it("lists the packs", () => {
    expect([...PACK_LANGS].sort()).toEqual(["en", "et", "fi"]);
    expect(hasPack("et")).toBe(true);
    expect(hasPack("fi")).toBe(true);
    expect(hasPack("ja")).toBe(false);
  });

  it("site key wins, then the pack, then English", () => {
    const m = messages("et", { today: "tänasel päeval" });
    expect(m.today).toBe("tänasel päeval");
    expect(m.tomorrow).toBe("homme");
    const ja = messages("ja", { today: "今日です" });
    expect(ja.today).toBe("今日です");
    expect(ja.tomorrow).toBe("tomorrow");
  });

  it("takes nested site overrides", () => {
    expect(messages("en", { booking: { title: "Reserve" } })["booking.title"]).toBe("Reserve");
  });
});

describe("dictionary()", () => {
  it("gives the same strings as the old hard-coded dictionaries", () => {
    for (const lang of ["et", "en"] as const) {
      const d = dictionary(lang) as unknown as Record<string, never>;
      const got: Record<string, unknown> = {};
      const walk = (o: Record<string, unknown>, p: string) => {
        for (const [k, v] of Object.entries(o)) {
          const key = p ? `${p}.${k}` : k;
          if (typeof v === "function") {
            const f = v as (...a: unknown[]) => string;
            if (["closesAt", "opensAt", "nextLunch", "soldOutUntil", "failedCall"].includes(k))
              got[`${key}(X)`] = f("X");
            else if (k === "servedBetween") got[`${key}(A,B)`] = f("A", "B");
            else if (k === "closedOn") {
              got[`${key}([a])`] = f(["a"]);
              got[`${key}([a,b])`] = f(["a", "b"]);
              got[`${key}([a,b,c])`] = f(["a", "b", "c"]);
            } else {
              got[`${key}(1)`] = f(1);
              got[`${key}(2)`] = f(2);
              got[`${key}(0)`] = f(0);
            }
          } else if (Array.isArray(v)) got[key] = v;
          else if (typeof v === "object" && v) walk(v as Record<string, unknown>, key);
          else got[key] = v;
        }
      };
      walk(d, "");
      expect(got).toEqual(golden[lang]);
    }
  });

  it("an override wins for one key and the rest stays", () => {
    const d = dictionary("et", { openNow: "Lahti" });
    expect(d.openNow).toBe("Lahti");
    expect(d.closedNow).toBe("Suletud");
    expect(d.closesAt("22:00")).toBe("Avatud kuni 22:00");
  });

  it("a plural override works", () => {
    const d = dictionary("en", {
      booking: { guests: { one: "{count} person", other: "{count} people" } },
    });
    expect(d.booking.guests(1)).toBe("1 person");
    expect(d.booking.guests(3)).toBe("3 people");
  });

  it("an unknown language gives English", () => {
    const d = dictionary("ja");
    expect(d.openNow).toBe("Open now");
    expect(d.booking.guests(2)).toBe("2 guests");
  });

  it("a key missing from a site override falls back", () => {
    const d = dictionary("ja", { openNow: "営業中" });
    expect(d.openNow).toBe("営業中");
    expect(d.closedNow).toBe("Closed");
  });
});

describe("packs in the build config", () => {
  it("package.json exports the raw packs", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    // Plain `npm publish` ignores publishConfig.exports, so the dist path is the real export.
    expect(pkg.exports["./messages/*.json"]).toBe("./dist/messages/*.json");
    expect(pkg.publishConfig.exports).toBeUndefined();
  });
});
