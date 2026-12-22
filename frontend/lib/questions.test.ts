import { describe, expect, it } from "vitest";
import { checkBody, checkQuestion, questionHref, tidyBody } from "./questions";

describe("question text", () => {
  it("keeps paragraphs and drops stray space", () => {
    expect(tidyBody("  line  one \r\n\r\n\r\n  line two \n\n")).toBe("line one\n\nline two");
    expect(tidyBody("\n\n first")).toBe("first");
    expect(tidyBody(" \n \n ")).toBe("");
  });

  it("checks a body", () => {
    expect(checkBody(" Try the pond \n after rain. ")).toEqual({ ok: true, text: "Try the pond\nafter rain." });
    expect(checkBody("  ")).toEqual({ ok: false, error: "body" });
    expect(checkBody("b".repeat(1001))).toEqual({ ok: false, error: "bodyLong" });
    expect(checkBody("é".repeat(1000))).toMatchObject({ ok: true });
    expect(checkBody("fine\nsee www.example.com")).toEqual({ ok: false, error: "link" });
    expect(checkBody("ping @mochi")).toEqual({ ok: false, error: "mention" });
    expect(checkBody("hidden‮text")).toEqual({ ok: false, error: "characters" });
  });

  it("checks a whole question", () => {
    expect(checkQuestion("  Where do   koi show up? ", " At night? ")).toEqual({
      ok: true,
      title: "Where do koi show up?",
      body: "At night?",
    });
    expect(checkQuestion(" ", "x")).toEqual({ ok: false, field: "title", error: "title" });
    expect(checkQuestion("t".repeat(101), "x")).toEqual({ ok: false, field: "title", error: "titleLong" });
    expect(checkQuestion("discord.gg/abc", "x")).toEqual({ ok: false, field: "title", error: "link" });
    expect(checkQuestion("Fine", "")).toEqual({ ok: false, field: "body", error: "body" });
  });

  it("builds a stable address", () => {
    expect(questionHref("abc-123")).toBe("/minicorner/questions/abc-123");
  });
});
