import { describe, expect, it } from "vitest";
import {
  closedNoticeText,
  dayRowView,
  groupHasDay,
  specialDaysFrom,
  specialRowView,
  splitSpecialDays,
  weekRowLabels,
  type WeeklyGroup,
} from "../src/hours";
import { hours } from "./fixtures";

const group = (over: Partial<WeeklyGroup>): WeeklyGroup => ({
  from: 1,
  to: 5,
  days: "E–R",
  hours: "11:00–22:00",
  closed: false,
  ...over,
});

describe("specialDaysFrom", () => {
  it.each([
    ["no today keeps all", undefined, ["2026-11-22"]],
    ["today before", "2026-11-20", ["2026-11-22"]],
    ["same day", "2026-11-22", ["2026-11-22"]],
    ["today after", "2026-11-23", []],
  ])("%s", (_n, today, dates) => {
    expect(specialDaysFrom(hours, "open", today).map((s) => s.date)).toEqual(dates);
  });
});

describe("splitSpecialDays", () => {
  const specials = [
    { date: "2026-12-24", closed: true, intervals: [], note: "Jõuluõhtu", holiday: null },
    {
      date: "2026-12-31",
      closed: false,
      intervals: [{ opens: "11:00", closes: "16:00" }],
      note: null,
      holiday: null,
    },
  ];
  it("table: closed dates apart, the rest listed", () => {
    const r = splitSpecialDays(specials, true);
    expect(r.closedDates).toEqual(["2026-12-24"]);
    expect(r.closedDays).toEqual([{ date: "2026-12-24", note: "Jõuluõhtu" }]);
    expect(r.listed.map((s) => s.date)).toEqual(["2026-12-31"]);
  });
  it("compact: everything listed, no notice", () => {
    const r = splitSpecialDays(specials, false);
    expect(r.closedDates).toEqual([]);
    expect(r.listed).toHaveLength(2);
  });
});

describe("closedNoticeText", () => {
  it.each([
    ["et", ["2026-12-24"], "Suletud: 24.12"],
    ["et", ["2026-12-24", "2026-12-25"], "Suletud: 24.12 ja 25.12"],
  ] as const)("%s %j", (lang, dates, expected) => {
    expect(closedNoticeText([...dates], lang)).toBe(expected);
  });
  it("shows the note when there is one", () => {
    expect(closedNoticeText([{ date: "2026-12-24", note: "Jõuluõhtu" }], "et")).toBe(
      "Suletud: 24.12 (Jõuluõhtu)",
    );
    expect(
      closedNoticeText(
        [
          { date: "2026-12-24", note: "Christmas Eve" },
          { date: "2026-12-25", note: null },
        ],
        "en",
      ),
    ).toBe("Closed on 24.12 (Christmas Eve) and 25.12");
  });
});

describe("groupHasDay", () => {
  it.each([
    ["2026-11-16", true],
    ["2026-11-20", true],
    ["2026-11-21", false],
    [undefined, false],
  ])("%s", (today, expected) => {
    expect(groupHasDay(group({}), today)).toBe(expected);
  });
});

describe("weekRowLabels", () => {
  it.each([
    ["compact range", group({}), "et", false, "E–R", "11:00–22:00"],
    ["table range", group({}), "et", true, "E kuni R", "11:00 kuni 22:00"],
    [
      "table single day",
      group({ from: 6, to: 6, days: "L" }),
      "et",
      true,
      "Laupäev",
      "11:00 kuni 22:00",
    ],
    ["compact single day", group({ from: 6, to: 6, days: "L" }), "et", false, "L", "11:00–22:00"],
    [
      "table closed",
      group({ from: 7, to: 7, days: "P", hours: "suletud", closed: true }),
      "et",
      true,
      "Pühapäev",
      "Suletud",
    ],
    ["table en", group({}), "en", true, "E to R", "11:00 to 22:00"],
  ] as const)("%s", (_n, g, lang, table, days, hrs) => {
    expect(weekRowLabels(g, lang, table)).toEqual({ days, hours: hrs });
  });
});

describe("dayRowView", () => {
  const sunday = hours.days[6]!;
  const monday = hours.days[0]!;
  it("labels today with the word, others with weekday and date", () => {
    expect(dayRowView(monday, "open", "et", "2026-11-16")).toMatchObject({
      date: "2026-11-16",
      isToday: true,
      dateLabel: "täna",
      label: "11:00–22:00",
      special: false,
      note: null,
    });
    expect(dayRowView(monday, "open", "et", "2026-11-15").dateLabel).toBe(
      "esmaspäev, 16. november",
    );
  });
  it("shows closed special days with their note", () => {
    expect(dayRowView(sunday, "open", "en", "2026-11-16")).toMatchObject({
      label: "closed",
      special: true,
      note: "Private event",
    });
  });
  it("is closed when the kind is missing, and falls back to the holiday", () => {
    const v = dayRowView({ ...monday, kitchen: null, holiday: "Püha" }, "kitchen", "et", "");
    expect(v).toMatchObject({ label: "suletud", special: false, note: "Püha" });
  });
});

describe("specialRowView", () => {
  it("builds the date label, hours and note", () => {
    const [s] = specialDaysFrom(hours, "open");
    expect(specialRowView(s!, "et")).toEqual({
      date: "2026-11-22",
      dateLabel: "pühapäev, 22. november",
      label: "suletud",
      note: "Private event",
    });
  });
  it("lists intervals and has no note when none", () => {
    expect(
      specialRowView(
        {
          date: "2026-12-31",
          closed: false,
          intervals: [{ opens: "11:00", closes: "16:00" }],
          note: null,
          holiday: null,
        },
        "et",
      ).label,
    ).toBe("11:00–16:00");
  });
});
