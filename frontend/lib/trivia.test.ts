import { describe, expect, it } from "vitest";
import { triviaCount, triviaHref } from "./trivia";

describe("trivia", () => {
  it("counts the rows of every section", () => {
    const section = (rows: number) => ({
      id: "s",
      title: { eng: "S" },
      columns: [],
      rows: Array.from({ length: rows }, () => ({})),
    });
    expect(triviaCount({ title: { eng: "T" }, sections: [section(2), section(3)] })).toBe(5);
    expect(triviaCount(null)).toBe(0);
  });

  it("points at the creature's own line when it has a slug", () => {
    expect(triviaHref("calico-koi")).toBe("/gallery/trivia#calico-koi");
    expect(triviaHref()).toBe("/gallery/trivia");
  });
});
