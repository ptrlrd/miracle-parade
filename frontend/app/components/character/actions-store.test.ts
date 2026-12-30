import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const INDEX = { version: 1, actions: [] };
const answers: (() => Promise<Response>)[] = [];
let asked = 0;

const ok = () => Promise.resolve(new Response(JSON.stringify(INDEX), { status: 200 }));
const status = (code: number) => () => Promise.resolve(new Response("", { status: code }));
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

vi.mock("@/lib/character-actions", () => ({
  readAnimIndex: (value: unknown) => (value && typeof value === "object" ? value : null),
}));

async function store() {
  return import("./actions-store");
}

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T12:00:00Z"));
  answers.length = 0;
  asked = 0;
  vi.stubGlobal("fetch", () => {
    asked += 1;
    return (answers.shift() ?? ok)();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the motion list", () => {
  it("is asked for once and kept", async () => {
    const { askForActions, actionsState } = await store();
    askForActions();
    askForActions();
    await settle();
    expect(actionsState().status).toBe("ready");
    askForActions();
    await settle();
    expect(asked).toBe(1);
  });

  it.each([
    ["the connection drops", offline],
    ["the server has a bad moment", status(503)],
    ["the answer is not a motion list", () => Promise.resolve(new Response("null", { status: 200 }))],
  ])("is asked for again on a later visit after %s", async (_, answer) => {
    const { askForActions, actionsState, RETRY_AFTER_FAILURE_MS } = await store();
    answers.push(answer);
    askForActions();
    await settle();
    expect(actionsState().status).toBe("missing");
    askForActions();
    await settle();
    expect(asked).toBe(1);
    vi.advanceTimersByTime(RETRY_AFTER_FAILURE_MS);
    askForActions();
    await settle();
    expect(asked).toBe(2);
    expect(actionsState().status).toBe("ready");
  });

  it("waits longer after each failure in a row, up to a minute", async () => {
    const { askForActions, RETRY_AFTER_FAILURE_MS, LONGEST_RETRY_WAIT_MS } = await store();
    answers.push(offline, offline, offline, offline, offline, offline, offline, offline);
    askForActions();
    await settle();
    vi.advanceTimersByTime(RETRY_AFTER_FAILURE_MS);
    askForActions();
    await settle();
    expect(asked).toBe(2);
    vi.advanceTimersByTime(RETRY_AFTER_FAILURE_MS);
    askForActions();
    await settle();
    expect(asked).toBe(2);
    vi.advanceTimersByTime(RETRY_AFTER_FAILURE_MS);
    askForActions();
    await settle();
    expect(asked).toBe(3);
    for (let turn = 0; turn < 5; turn += 1) {
      vi.advanceTimersByTime(LONGEST_RETRY_WAIT_MS);
      askForActions();
      await settle();
    }
    expect(asked).toBe(8);
    vi.advanceTimersByTime(LONGEST_RETRY_WAIT_MS - 1);
    askForActions();
    await settle();
    expect(asked).toBe(8);
  });

  it("is not asked for again for five minutes when it is really not there", async () => {
    const { askForActions, actionsState, RETRY_AFTER_NOT_THERE_MS } = await store();
    answers.push(status(404));
    askForActions();
    await settle();
    expect(actionsState().status).toBe("missing");
    for (let visit = 0; visit < 50; visit += 1) {
      vi.advanceTimersByTime(5_000);
      askForActions();
    }
    await settle();
    expect(asked).toBe(1);
    vi.advanceTimersByTime(RETRY_AFTER_NOT_THERE_MS);
    askForActions();
    await settle();
    expect(asked).toBe(2);
    expect(actionsState().status).toBe("ready");
  });

  it("never retries on its own while nobody asks", async () => {
    const { askForActions } = await store();
    answers.push(offline);
    askForActions();
    await settle();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(asked).toBe(1);
  });
});
