import { describe, expect, it } from "vitest";
import { createLatestSaver, type LatestSaverState, type SaveOutcome } from "./latest-saver";

function setup(outcomes: SaveOutcome[] | ((value: string) => SaveOutcome)) {
  let saved = "classic";
  const calls: string[] = [];
  const states: LatestSaverState<string>[] = [];
  const waits: number[] = [];
  const queue = Array.isArray(outcomes) ? [...outcomes] : null;
  const choose = createLatestSaver<string>({
    saved: () => saved,
    save: async (value) => {
      calls.push(value);
      const outcome = queue ? (queue.shift() ?? "saved") : (outcomes as (value: string) => SaveOutcome)(value);
      if (outcome === "saved") saved = value;
      return outcome;
    },
    notify: (state) => states.push(state),
    wait: async (ms) => {
      waits.push(ms);
      await Promise.resolve();
    },
  });
  return { choose, calls, states, waits };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("createLatestSaver", () => {
  it("shows the choice at once and saves it once", async () => {
    const { choose, calls, states } = setup(["saved"]);
    choose("sunset");
    expect(states[0]).toEqual({ shown: "sunset", failed: false });
    await settle();
    expect(calls).toEqual(["sunset"]);
    expect(states.at(-1)).toEqual({ shown: null, failed: false });
  });

  it("coalesces rapid choices into one save of the latest", async () => {
    const { choose, calls } = setup(["saved"]);
    for (const next of ["sunset", "night", "starsea", "paper"]) choose(next);
    await settle();
    expect(calls).toEqual(["paper"]);
  });

  it("saves the latest choice made while a save was in flight", async () => {
    const { choose, calls } = setup(() => "saved");
    choose("sunset");
    await Promise.resolve();
    await Promise.resolve();
    choose("night");
    await settle();
    expect(calls.at(-1)).toBe("night");
  });

  it("retries once after a rate limit or a network failure and then succeeds", async () => {
    const { choose, calls, states, waits } = setup(["retry", "saved"]);
    choose("night");
    await settle();
    expect(calls).toEqual(["night", "night"]);
    expect(waits.length).toBe(2);
    expect(states.at(-1)).toEqual({ shown: null, failed: false });
  });

  it("shows the error and reverts after the retry fails too", async () => {
    const { choose, calls, states } = setup(["retry", "retry"]);
    choose("night");
    await settle();
    expect(calls).toEqual(["night", "night"]);
    expect(states.at(-1)).toEqual({ shown: null, failed: true });
  });

  it("does not retry a refusal", async () => {
    const { choose, calls, states } = setup(["failed"]);
    choose("night");
    await settle();
    expect(calls).toEqual(["night"]);
    expect(states.at(-1)).toEqual({ shown: null, failed: true });
  });

  it("does nothing when the choice is already saved", async () => {
    const { choose, calls } = setup(["saved"]);
    choose("classic");
    await settle();
    expect(calls).toEqual([]);
  });
});
