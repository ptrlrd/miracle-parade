import { describe, expect, it } from "vitest";
import { composeKeyOf, latestComposer } from "./passport-composer";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("latestComposer", () => {
  it("keeps only the newest result when an older composition finishes late", async () => {
    const accepted: string[] = [];
    const discarded: string[] = [];
    const composer = latestComposer<string>((value) => accepted.push(value), (value) => discarded.push(value));
    const slow = deferred<string>();
    const fast = deferred<string>();
    const first = composer.run("classic", () => slow.promise);
    const second = composer.run("starsea", () => fast.promise);
    fast.resolve("starsea picture");
    await second;
    slow.resolve("classic picture");
    await first;
    expect(accepted).toEqual(["starsea picture"]);
    expect(discarded).toEqual(["classic picture"]);
  });

  it("accepts results in order when each finishes before the next starts", async () => {
    const accepted: string[] = [];
    const composer = latestComposer<string>((value) => accepted.push(value), () => undefined);
    await composer.run("a", async () => "one");
    await composer.run("b", async () => "two");
    expect(accepted).toEqual(["one", "two"]);
  });

  it("drops a result that arrives after the composer was cancelled", async () => {
    const accepted: string[] = [];
    const discarded: string[] = [];
    const composer = latestComposer<string>((value) => accepted.push(value), (value) => discarded.push(value));
    const late = deferred<string>();
    const running = composer.run("a", () => late.promise);
    composer.cancel();
    late.resolve("late");
    await running;
    expect(accepted).toEqual([]);
    expect(discarded).toEqual(["late"]);
  });

  it("ignores a composition that fails and does not accept anything for it", async () => {
    const accepted: string[] = [];
    const composer = latestComposer<string>((value) => accepted.push(value), () => undefined);
    await composer.run("a", async () => {
      throw new Error("canvas");
    });
    expect(accepted).toEqual([]);
  });
});

describe("composeKeyOf", () => {
  const base = { cardPath: "/og/passport/x.png?t=1", format: "wide", figure: 1, hobbies: true };
  it("changes with every input the picture is made from", () => {
    const key = composeKeyOf(base);
    expect(composeKeyOf({ ...base, cardPath: "/og/passport/x.png?t=2" })).not.toBe(key);
    expect(composeKeyOf({ ...base, format: "tall" })).not.toBe(key);
    expect(composeKeyOf({ ...base, figure: 2 })).not.toBe(key);
    expect(composeKeyOf({ ...base, hobbies: false })).not.toBe(key);
    expect(composeKeyOf({ ...base })).toBe(key);
  });
});
