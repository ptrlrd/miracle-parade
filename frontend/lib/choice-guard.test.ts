import { describe, expect, it } from "vitest";
import { createChoiceGuard, type ChoiceState } from "./choice-guard";

function setup() {
  const states: ChoiceState<string>[] = [];
  return { states, choose: createChoiceGuard<string>((state) => states.push(state)) };
}

function deferred() {
  let settle: (saved: boolean) => void = () => undefined;
  const promise = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe("createChoiceGuard", () => {
  it("shows the choice while saving and clears it when saved", async () => {
    const { states, choose } = setup();
    const gate = deferred();
    const run = choose("tall", "wide", () => gate.promise);
    expect(states).toEqual([{ pending: "tall", failed: false }]);
    gate.settle(true);
    expect(await run).toBe(true);
    expect(states.at(-1)).toEqual({ pending: null, failed: false });
  });

  it("sends one save while another is in flight", async () => {
    const { choose } = setup();
    const gate = deferred();
    let sent = 0;
    const save = () => {
      sent += 1;
      return gate.promise;
    };
    const first = choose("tall", "wide", save);
    expect(await choose("wide", "wide", save)).toBe(false);
    expect(await choose("tall", "wide", save)).toBe(false);
    expect(sent).toBe(1);
    gate.settle(true);
    await first;
    await choose("wide", "tall", () => Promise.resolve(true));
  });

  it("rolls back and reports a refused save", async () => {
    const { states, choose } = setup();
    expect(await choose("tall", "wide", () => Promise.resolve(false))).toBe(false);
    expect(states).toEqual([
      { pending: "tall", failed: false },
      { pending: null, failed: true },
    ]);
  });

  it("treats a thrown save as a failure and accepts the next choice", async () => {
    const { states, choose } = setup();
    await choose("tall", "wide", () => Promise.reject(new Error("offline")));
    expect(states.at(-1)).toEqual({ pending: null, failed: true });
    expect(await choose("tall", "wide", () => Promise.resolve(true))).toBe(true);
    expect(states.at(-1)).toEqual({ pending: null, failed: false });
  });

  it("does nothing for the value already saved", async () => {
    const { states, choose } = setup();
    expect(await choose("wide", "wide", () => Promise.resolve(true))).toBe(false);
    expect(states).toEqual([]);
  });
});
