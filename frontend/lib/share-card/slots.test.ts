import { describe, expect, it } from "vitest";
import { keepRecent } from "./kept";
import { createSlots, TooBusy } from "./slots";

function gate() {
  let open = () => undefined as void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open: () => open(), opened };
}

describe("render slots", () => {
  it("never runs more than the limit, even when a slot is handed over", async () => {
    const slots = createSlots(2);
    let now = 0;
    let most = 0;
    const work = async () => {
      now += 1;
      most = Math.max(most, now);
      await new Promise((resolve) => setTimeout(resolve, 2));
      now -= 1;
    };
    const first = Array.from({ length: 6 }, () => slots.run(work));
    await first[0];
    await Promise.all([...first, ...Array.from({ length: 6 }, () => slots.run(work))]);
    expect(most).toBe(2);
  });

  it("turns work away once the queue is full, and recovers", async () => {
    const slots = createSlots(1);
    const { open, opened } = gate();
    const running = slots.run(() => opened, 1);
    const waiting = slots.run(async () => "waited", 1);
    await expect(slots.run(async () => "late", 1)).rejects.toBeInstanceOf(TooBusy);
    open();
    await running;
    expect(await waiting).toBe("waited");
    expect(await slots.run(async () => "again", 1)).toBe("again");
  });

  it("frees the slot when the work fails", async () => {
    const slots = createSlots(1);
    await expect(slots.run(async () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    expect(await slots.run(async () => 1, 0)).toBe(1);
  });
});

describe("kept drawings", () => {
  it("drops the least recently used and the too old", () => {
    const kept = keepRecent<number>(2);
    kept.set("a", 1);
    kept.set("b", 2);
    kept.get("a");
    kept.set("c", 3);
    expect([kept.get("a"), kept.get("b"), kept.get("c")]).toEqual([1, undefined, 3]);
    const stale = keepRecent<number>(2, 0);
    stale.set("a", 1);
    expect(stale.get("a")).toBeUndefined();
  });
});
