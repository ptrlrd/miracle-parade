export type SaveOutcome = "saved" | "retry" | "failed";

export interface LatestSaverState<T> {
  shown: T | null;
  failed: boolean;
}

export interface LatestSaverOptions<T> {
  saved: () => T;
  save: (value: T) => Promise<SaveOutcome>;
  notify: (state: LatestSaverState<T>) => void;
  settleMs?: number;
  retryMs?: number;
  wait?: (ms: number) => Promise<void>;
}

const SETTLE_MS = 300;
const RETRY_MS = 1500;

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createLatestSaver<T>(options: LatestSaverOptions<T>) {
  const wait = options.wait ?? pause;
  const settleMs = options.settleMs ?? SETTLE_MS;
  const retryMs = options.retryMs ?? RETRY_MS;
  let wanted: T | null = null;
  let running = false;

  async function attempt(value: T): Promise<boolean> {
    for (let tries = 0; tries < 2; tries += 1) {
      let outcome: SaveOutcome;
      try {
        outcome = await options.save(value);
      } catch {
        outcome = "retry";
      }
      if (outcome === "saved") return true;
      if (outcome === "failed" || tries === 1) return false;
      await wait(retryMs);
    }
    return false;
  }

  async function drain() {
    running = true;
    await wait(settleMs);
    let ok = true;
    while (ok && wanted !== null && wanted !== options.saved()) {
      const value = wanted;
      ok = await attempt(value);
      if (ok && wanted === value) wanted = null;
    }
    running = false;
    wanted = null;
    options.notify({ shown: null, failed: !ok });
  }

  return function choose(next: T) {
    wanted = next;
    options.notify({ shown: next, failed: false });
    if (!running) void drain();
  };
}
