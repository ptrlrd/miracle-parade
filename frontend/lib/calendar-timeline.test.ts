import { describe, expect, it } from "vitest";
import { birthdayMarks, packLabels } from "./calendar-timeline";

const DAY = 86_400_000;

describe("birthday marks", () => {
  const range = { from: Date.UTC(2026, 11, 1), to: Date.UTC(2027, 2, 1) };
  const people = [
    { slug: "ana", name: "Ana", month: 12, day: 8 },
    { slug: "bo", name: "Bo", month: 2, day: 14 },
    { slug: "cy", name: "Cy", month: 7, day: 5 },
  ];

  it("places each birthday once per year it falls in the window, in date order", () => {
    const marks = birthdayMarks(people, range);
    expect(marks.map((mark) => mark.key)).toEqual(["ana:2026", "bo:2027"]);
    expect(new Date(marks[0].at).toISOString()).toBe("2026-12-08T04:00:00.000Z");
  });

  it("repeats a birthday when the window spans more than a year", () => {
    const wide = { from: range.from, to: range.from + 400 * DAY };
    expect(birthdayMarks(people, wide).filter((mark) => mark.slug === "ana")).toHaveLength(2);
  });
});

describe("label packing", () => {
  it("puts overlapping labels on the next free row and drops them when rows run out", () => {
    const spans = [
      { start: 0, width: 10 },
      { start: 5, width: 10 },
      { start: 8, width: 10 },
      { start: 12, width: 10 },
      { start: 30, width: 10 },
    ];
    expect(packLabels(spans, 2)).toEqual([0, 1, -1, 0, 0]);
  });
});
