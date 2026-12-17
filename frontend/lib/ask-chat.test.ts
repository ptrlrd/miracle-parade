import { describe, expect, it } from "vitest";
import {
  isGreeting,
  markReported,
  CHAT_KEEP,
  chatId,
  addMessage,
  pickStarter,
  readPool,
  readHelper,
  readThread,
  replyMessage,
  supportExchange,
  ringOffset,
  isSentSticker,
  pickSticker,
  stickerUrl,
  SENT_STICKERS,
  type ChatMessage,
} from "./ask-chat";

describe("greetings", () => {
  it("knows a plain hello in any language, with or without the helper's name", () => {
    for (const said of ["hi", "Hello!", "hey trixie", "  hola ", "こんにちは", "Привет!"]) {
      expect(isGreeting(said)).toBe(true);
    }
  });

  it("leaves real questions alone", () => {
    for (const said of ["hi how do i get dough", "hello kitty bed", "where is mobai"]) {
      expect(isGreeting(said)).toBe(false);
    }
  });
});

describe("stickers", () => {
  it("knows the fifteen emojis a visitor can send", () => {
    expect(SENT_STICKERS).toHaveLength(15);
    expect(SENT_STICKERS.every(isSentSticker)).toBe(true);
    expect(isSentSticker("love")).toBe(false);
    expect(isSentSticker("")).toBe(false);
    expect(isSentSticker("Hi")).toBe(false);
  });

  it("picks every reply sticker across the roll and stays in range at the edges", () => {
    const picked = new Set(Array.from({ length: 150 }, (_, at) => pickSticker(at / 150)));
    expect([...picked].sort()).toEqual([...SENT_STICKERS].sort());
    expect(pickSticker(0)).toBe("smile");
    expect(pickSticker(1)).toBe("clap");
    expect(pickSticker(-1)).toBe("smile");
  });

  it("points emoji images at the CDN", () => {
    expect(stickerUrl("think")).toMatch(/^https:\/\/.+\/icons\/emoji\/think\.webp$/);
  });

  it("restores sent and replied stickers but drops unknown ones", () => {
    const saved = JSON.stringify([
      { kind: "sticker", text: "hi" },
      { kind: "stickerReply", text: "clap" },
      { kind: "sticker", text: "https://elsewhere.test/x.webp" },
      { kind: "stickerReply", text: "" },
    ]);
    expect(readThread(saved).map((message) => [message.kind, message.text])).toEqual([
      ["sticker", "hi"],
      ["stickerReply", "clap"],
    ]);
    const thread = addMessage(addMessage([], { kind: "sticker", text: "cute" }), {
      kind: "stickerReply",
      text: "laugh",
    });
    expect(readThread(JSON.stringify(thread))).toEqual(thread);
  });
});

describe("the helper character", () => {
  const status = {
    helper: {
      slug: "trixie",
      name: { eng: "Trixie", jpn: "トリクシー" },
      icon: "https://cdn.miracleparade.com/icons/0016Npc_Queke_s.webp",
    },
    starters: [
      { kind: "gifts", name: { eng: "Yunguo", jpn: "ユングォ" } },
      { kind: "where", name: { eng: "Calico Koi" } },
      { kind: "ingredients", name: { eng: "Steamed Seafood" } },
      { kind: "poem", name: { eng: "Nope" } },
      { kind: "gifts", name: {} },
      null,
    ],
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

  it("reads the pool of example questions and picks one by a roll", () => {
    const pool = readPool(status, "jpn");
    expect(pool).toEqual([
      { kind: "gifts", name: "ユングォ" },
      { kind: "where", name: "Calico Koi" },
      { kind: "ingredients", name: "Steamed Seafood" },
    ]);
    expect(pickStarter(pool, 0)).toEqual(pool[0]);
    expect(pickStarter(pool, 0.5)).toEqual(pool[1]);
    expect(pickStarter(pool, 0.999)).toEqual(pool[2]);
    expect(pickStarter(pool, 1)).toEqual(pool[2]);
    expect(pickStarter([], 0.3)).toBeNull();
    expect(readPool({}, "eng")).toEqual([]);
    expect(readPool({ starters: "no" }, "eng")).toEqual([]);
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
    const base = { cached: false, cooldown: 5, report: null };
    expect(replyMessage({ ...base, kind: "answer", answer: "At night.", sources, written: true })).toMatchObject({
      kind: "answer",
      text: "At night.",
      sources,
    });
    expect(replyMessage({ ...base, kind: "uncovered", answer: "English text", sources: [], written: false })).toMatchObject({
      kind: "uncovered",
      text: "",
      sources: [],
    });
    expect(replyMessage({ ...base, kind: "declined", answer: "Off my beat!", sources, written: true })).toMatchObject({
      kind: "declined",
      text: "Off my beat!",
      sources: [],
    });
    expect(replyMessage({ ...base, kind: "uncovered", answer: "Not in my notes.", sources, written: true })).toMatchObject({
      kind: "uncovered",
      text: "Not in my notes.",
      sources: [],
    });
    expect(replyMessage({ ...base, kind: "resting", answer: "English text", sources, written: false })).toMatchObject({
      kind: "resting",
      text: "",
      sources,
    });
  });

  it("answers the support box in the thread without a request", () => {
    const thread = supportExchange([], "Get technical support or report a bug");
    expect(thread.map((message) => [message.kind, message.text])).toEqual([
      ["question", "Get technical support or report a bug"],
      ["support", ""],
    ]);
    expect(readThread(JSON.stringify(thread)).map((message) => message.kind)).toEqual(["question", "support"]);
    expect(readThread(JSON.stringify([{ kind: "declined", text: "Off my beat!", sources: [] }]))).toHaveLength(1);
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
    expect(readThread(saved)).toMatchObject([
      { id: 1, kind: "question", text: "where is the koi", sources: [], seconds: 0 },
      { id: 2, kind: "answer", text: "At night.", sources: [{ title: "Koi", href: "/gallery/koi" }], seconds: 0 },
    ]);
    expect(readThread("not json")).toMatchObject([]);
    expect(readThread('{"a":1}')).toMatchObject([]);
    expect(readThread(null)).toMatchObject([]);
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

  it("keeps one random id per chat and refuses anything odd", () => {
    expect(chatId("0f8fad5b-d9cb-469f-a165-70867728950e", () => "unused-unused")).toBe(
      "0f8fad5b-d9cb-469f-a165-70867728950e",
    );
    expect(chatId(null, () => "fresh-id-0001")).toBe("fresh-id-0001");
    expect(chatId("<script>", () => "fresh-id-0002")).toBe("fresh-id-0002");
    expect(chatId(null, () => "no")).toBeNull();
  });
});

describe("reporting an answer", () => {
  const token = "0f8fad5b-d9cb-469f-a165-70867728950e";

  it("carries the report token from the reply to the message and back from storage", () => {
    const reply = { kind: "answer" as const, answer: "At night.", sources: [], written: true, cached: false, cooldown: 0, report: token };
    const thread = addMessage([], replyMessage(reply));
    expect([thread[0].report, thread[0].reported]).toEqual([token, false]);
    const sent = markReported(thread, thread[0].id);
    expect(sent[0].reported).toBe(true);
    const restored = readThread(JSON.stringify(sent));
    expect([restored[0].report, restored[0].reported]).toEqual([token, true]);
  });

  it("drops a stored token that is not a token", () => {
    const stored = JSON.stringify([{ kind: "answer", text: "x", report: "<script>", reported: "yes" }]);
    expect(readThread(stored)[0]).toMatchObject({ report: null, reported: false });
  });
});
