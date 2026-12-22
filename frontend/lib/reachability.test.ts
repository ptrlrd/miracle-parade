import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetReachability, remembered } from "./reachability";

beforeEach(() => {
  vi.useFakeTimers();
  forgetReachability();
});

afterEach(() => vi.useRealTimers());

describe("remembered reachability", () => {
  it("shares one probe among the first callers", async () => {
    const probe = vi.fn(async () => true);
    const answers = await Promise.all(Array.from({ length: 20 }, () => remembered(probe)));
    expect(answers.every(Boolean)).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("answers at once after expiry and runs exactly one background probe", async () => {
    await remembered(async () => true);
    vi.advanceTimersByTime(11_000);
    let release: (up: boolean) => void = () => {};
    const probe = vi.fn(() => new Promise<boolean>((resolve) => (release = resolve)));
    const settled: boolean[] = [];
    const calls = Array.from({ length: 30 }, () => remembered(probe).then((up) => settled.push(up)));
    await Promise.all(calls);
    expect(settled).toHaveLength(30);
    expect(settled.every((up) => up)).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
    release(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(await remembered(probe)).toBe(false);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("keeps a down answer for three seconds and an up answer for ten", async () => {
    const probe = vi.fn(async () => false);
    await remembered(probe);
    vi.advanceTimersByTime(2_000);
    await remembered(probe);
    expect(probe).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_500);
    await remembered(probe);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("treats a probe that throws as down", async () => {
    expect(await remembered(async () => Promise.reject(new Error("boom")))).toBe(false);
  });
});
