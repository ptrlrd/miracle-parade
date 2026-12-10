import { describe, expect, it } from "vitest";
import {
  CHAT_KEEP,
  addMessage,
  readExamples,
  readHelper,
  readThread,
  replyMessage,
  ringOffset,
  startersFor,
  type ChatMessage,
} from "./ask-chat";

describe("the helper character", () => {
  const status = {
    helper: {
      slug: "trixie",
      name: { eng: "Trixie", jpn: "トリクシー" },
      icon: "https://cdn.miracleparade.com/icons/0016Npc_Queke_s.webp",
    },
    examples: { neighbor: { eng: "Mobai", jpn: "モバイ" }, creature: { eng: "Calico Koi" } },
  };

  it("reads her name in the visitor's language", () => {
    expect(readHelper(status, "jpn")).toEqual({ slug: "trixie", name: "トリクシー", icon: status.helper.icon });
    expect(readHelper(status, "deu")?.name).toBe("Trixie");
    expect(readHelper({ helper: null }, "eng")).toBeNull();
    expect(readHelper({ helper: { slug: "x", name: {} } }, "eng")).toBeNull();
    expect(readHelper(null, "eng")).toBeNull();
  });

  it("only takes an icon from an https image address", () => {
    for (const icon of ["http://cdn.example/x.webp", "javascript:alert(1)", "https://cdn.example/x.svg", 5]) {
      expect(readHelper({ helper: { ...status.helper, icon } }, "eng")?.icon).toBeNull();
    }
  });

  it("offers only the starters it has names for", () => {
    expect(readExamples(status, "jpn")).toEqual({ neighbor: "モバイ", creature: "Calico Koi" });
    expect(startersFor(readExamples(status, "eng"))).toEqual(["gifts", "where", "howTo", "currencies"]);
    expect(startersFor({ creature: "Calico Koi" })).toEqual(["where", "howTo", "currencies"]);
    expect(startersFor(readExamples({}, "eng"))).toEqual(["howTo", "currencies"]);
  });
});

describe("the chat thread", () => {
  it("numbers messages and keeps the newest twenty", () => {
    let thread: ChatMessage[] = [];
    for (let at = 0; at < CHAT_KEEP + 5; at += 1) {
      thread = addMessage(thread, { kind: "question", text: `q${at}` });
    }
    expect(thread).toHaveLength(CHAT_KEEP);
    expect(thread[0].text).toBe("q5");
    expect(new Set(thread.map((message) => message.id)).size).toBe(CHAT_KEEP);
    expect(thread[CHAT_KEEP - 1].id).toBe(CHAT_KEEP + 5);
  });

  it("turns a reply into a message", () => {
    const sources = [{ title: "Koi", href: "/gallery/koi" }];
    expect(replyMessage({ kind: "answer", answer: "At night.", sources, cached: false, cooldown: 60 })).toEqual({
      kind: "answer",
      text: "At night.",
      sources,
    });
    expect(replyMessage({ kind: "uncovered", answer: "English text", sources: [], cached: false, cooldown: 0 })).toEqual({
      kind: "uncovered",
      text: "",
      sources: [],
    });
  });

  it("restores a saved thread and drops anything odd", () => {
    const saved = JSON.stringify([
      { id: 9, kind: "question", text: "where is the koi", sources: [], seconds: 0 },
      { id: 10, kind: "answer", text: "At night.", sources: [{ title: "Koi", href: "/gallery/koi" }, { title: "Bad", href: "https://evil.example" }] },
      { id: 11, kind: "wait", text: "", seconds: 30 },
      { id: 12, kind: "poem", text: "x" },
      { kind: "answer", text: 5 },
      null,
    ]);
    expect(readThread(saved)).toEqual([
      { id: 1, kind: "question", text: "where is the koi", sources: [], seconds: 0 },
      { id: 2, kind: "answer", text: "At night.", sources: [{ title: "Koi", href: "/gallery/koi" }], seconds: 0 },
    ]);
    expect(readThread("not json")).toEqual([]);
    expect(readThread('{"a":1}')).toEqual([]);
    expect(readThread(null)).toEqual([]);
  });
});

describe("the cooldown ring", () => {
  it("empties as the wait runs out", () => {
    expect(ringOffset(60, 60, 100)).toBe(0);
    expect(ringOffset(30, 60, 100)).toBe(50);
    expect(ringOffset(0, 60, 100)).toBe(100);
    expect(ringOffset(90, 60, 100)).toBe(0);
    expect(ringOffset(10, 0, 100)).toBe(100);
  });
});
