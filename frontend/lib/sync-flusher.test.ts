import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncFlusher } from "@/lib/sync-flusher";

function setup(results: boolean[]) {
  let pending = 1;
  const pushes: number[] = [];
  const notes: boolean[] = [];
  const queue = [...results];
  const flusher = syncFlusher({
    push: async () => {
      pushes.push(Date.now());
      const ok = queue.length > 0 ? queue.shift()! : true;
      if (ok) pending = 0;
      return { ok };
    },
    leftover: () => pending,
    waiting: () => false,
    retryDelay: (failures) => (failures <= 2 ? failures * 1000 : null),
    pushDelay: 100,
    slowRetry: 5000,
    noteAfter: 3000,
    onUnsent: (shown) => notes.push(shown),
  });
  return { flusher, pushes, notes, markPending: () => (pending = 1), isPending: () => pending > 0 };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("sending changes that failed", () => {
  it("sends a change shortly after it was made and stays quiet", async () => {
    const world = setup([true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    expect(world.pushes).toHaveLength(1);
    expect(world.isPending()).toBe(false);
    expect(world.notes.every((shown) => shown === false)).toBe(true);
  });

  it("retries after a failure, on a growing delay and then a slow one", async () => {
    const world = setup([false, false, false, false, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(world.pushes).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(5000);
    expect(world.pushes).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(5000);
    expect(world.pushes).toHaveLength(5);
    expect(world.isPending()).toBe(false);
  });

  it("waits out the backoff however often the tab is shown, left or back online", async () => {
    const world = setup([false, false, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(100);
    expect(world.pushes).toHaveLength(1);
    for (let at = 0; at < 9; at += 1) {
      await vi.advanceTimersByTimeAsync(100);
      world.flusher.nudge();
      world.flusher.leave();
    }
    expect(world.pushes).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(world.pushes).toHaveLength(2);
    expect(world.pushes[1] - world.pushes[0]).toBe(1000);
  });

  it("sends at once when the tab is shown after a retry timer that never ran", async () => {
    const world = setup([false, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(100);
    vi.setSystemTime(Date.now() + 5000);
    world.flusher.nudge();
    await vi.advanceTimersByTimeAsync(0);
    expect(world.pushes).toHaveLength(2);
    expect(world.isPending()).toBe(false);
  });

  it("does nothing on a nudge when everything is already sent", async () => {
    const world = setup([true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    const before = world.pushes.length;
    world.flusher.nudge();
    await vi.advanceTimersByTimeAsync(10);
    expect(world.pushes.length).toBe(before);
  });

  it("shows the unsaved note only after the change stayed unsent, and hides it when sent", async () => {
    const world = setup([false, false, false, false, false, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    await vi.advanceTimersByTimeAsync(1000);
    expect(world.notes).not.toContain(true);
    await vi.advanceTimersByTimeAsync(2500);
    expect(world.notes).toContain(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(world.notes.at(-1)).toBe(false);
  });

  it("never shows the note for a short outage that clears quickly", async () => {
    const world = setup([false, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    await vi.advanceTimersByTimeAsync(1200);
    expect(world.notes).not.toContain(true);
    expect(world.isPending()).toBe(false);
  });

  it("sends changes made while a send is running afterwards, and stops cleanly", async () => {
    const world = setup([true, true]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    world.markPending();
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(150);
    expect(world.pushes).toHaveLength(2);
    world.flusher.stop();
    world.markPending();
    world.flusher.change();
    world.flusher.nudge();
    await vi.advanceTimersByTimeAsync(10000);
    expect(world.pushes).toHaveLength(2);
  });

  it("pushes once per change and never again on its own", async () => {
    const world = setup([]);
    world.flusher.change();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(world.pushes).toHaveLength(1);
    world.markPending();
    for (let at = 0; at < 10; at += 1) world.flusher.change();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(world.pushes).toHaveLength(2);
  });

  it("keeps sending a backlog in parts and stops when it no longer shrinks", async () => {
    let left = 30;
    let floor = 0;
    let pushes = 0;
    const flusher = syncFlusher({
      push: async () => {
        pushes += 1;
        left = Math.max(floor, left - 10);
        return { ok: true };
      },
      leftover: () => left,
      waiting: () => false,
      retryDelay: () => 1000,
      pushDelay: 100,
      slowRetry: 5000,
      noteAfter: 3000,
      onUnsent: () => undefined,
    });
    flusher.change();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushes).toBe(3);
    left = 20;
    floor = 15;
    flusher.change();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(pushes).toBe(5);
  });
});
