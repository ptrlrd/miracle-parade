import { describe, expect, it } from "vitest";
import {
  answerParagraphs,
  checkQuestion,
  isSitePath,
  readReply,
  safeSources,
  secondsLeft,
} from "./ask-site";

describe("ask the site sources", () => {
  it("keeps only paths on this site", () => {
    expect(isSitePath("/gallery/starlit-koi")).toBe(true);
    expect(isSitePath("/")).toBe(true);
    for (const bad of ["//evil.example", "https://evil.example", "javascript:alert(1)", "gallery/koi", "/a b", "", 5, null]) {
      expect(isSitePath(bad), String(bad)).toBe(false);
    }
  });

  it("drops bad and repeated sources", () => {
    expect(
      safeSources([
        { title: " Starlit Koi ", href: "/gallery/starlit-koi" },
        { title: "Again", href: "/gallery/starlit-koi" },
        { title: "Evil", href: "https://evil.example" },
        { title: "", href: "/data/sizes" },
        { href: "/data/sizes" },
        null,
        "x",
      ]),
    ).toEqual([{ title: "Starlit Koi", href: "/gallery/starlit-koi" }]);
    expect(safeSources("nope")).toEqual([]);
  });
});

describe("ask the site replies", () => {
  it("reads a well-formed reply", () => {
    expect(
      readReply({
        kind: "answer",
        answer: "At night.",
        sources: [{ title: "Starlit Koi", href: "/gallery/starlit-koi" }],
        cached: true,
        cooldown: 59.2,
      }),
    ).toEqual({
      kind: "answer",
      answer: "At night.",
      sources: [{ title: "Starlit Koi", href: "/gallery/starlit-koi" }],
      cached: true,
      cooldown: 60,
      written: true,
    });
    expect(readReply({ kind: "uncovered", answer: "", sources: [] })).toMatchObject({
      kind: "uncovered",
      cooldown: 0,
      written: false,
    });
    expect(readReply({ kind: "declined", answer: "Off my beat!", sources: [], cooldown: 0, via: "cache" })).toMatchObject({
      kind: "declined",
      cooldown: 0,
      written: true,
    });
    expect(readReply({ kind: "uncovered", answer: "Not in my notes.", sources: [], via: "model" })).toMatchObject({
      written: true,
    });
  });

  it("refuses anything else", () => {
    for (const bad of [null, "text", {}, { kind: "wait", answer: "" }, { kind: "answer" }, { kind: "answer", answer: 5 }]) {
      expect(readReply(bad)).toBeNull();
    }
  });

  it("splits an answer into paragraphs", () => {
    expect(answerParagraphs(" one \n\n two\nthree \n")).toEqual(["one", "two", "three"]);
    expect(answerParagraphs("  ")).toEqual([]);
  });
});

describe("ask the site questions", () => {
  it("tidies and limits a question", () => {
    expect(checkQuestion("  where   is the koi? ")).toEqual({ ok: true, question: "where is the koi?" });
    expect(checkQuestion("  \n ")).toEqual({ ok: false, error: "empty" });
    expect(checkQuestion("x".repeat(301))).toEqual({ ok: false, error: "long" });
    expect(checkQuestion("é".repeat(300))).toMatchObject({ ok: true });
    expect(checkQuestion("abcdef", 5)).toEqual({ ok: false, error: "long" });
  });

  it("counts a cooldown down", () => {
    expect(secondsLeft(61_000, 1_000)).toBe(60);
    expect(secondsLeft(61_000, 60_500)).toBe(1);
    expect(secondsLeft(61_000, 61_000)).toBe(0);
    expect(secondsLeft(61_000, 99_000)).toBe(0);
  });
});
