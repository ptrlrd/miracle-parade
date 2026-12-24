export type PushResult = { ok: true } | { ok: false; retryAfter?: number; halt?: boolean };

export interface FlusherOptions {
  push: (leaving: boolean) => Promise<PushResult>;
  leftover: () => number;
  waiting: () => boolean;
  retryDelay: (failures: number) => number | null;
  pushDelay: number;
  slowRetry: number;
  noteAfter: number;
  onUnsent: (shown: boolean) => void;
}

export interface Flusher {
  change: () => void;
  nudge: () => void;
  leave: () => void;
  flush: () => Promise<boolean>;
  finish: () => Promise<void>;
  needed: () => boolean;
  resume: () => void;
  stop: () => void;
}

const FAILED: PushResult = { ok: false };

export function syncFlusher(options: FlusherOptions): Flusher {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;
  let made = 0;
  let sent = 0;
  let failures = 0;
  let blockedUntil = 0;
  let stopped = false;
  let halted = false;

  const needed = () => made !== sent || options.waiting() || options.leftover() > 0;
  const blocked = () => Date.now() < blockedUntil;

  const schedule = (delay: number) => {
    clearTimeout(timer);
    if (!stopped && !halted) timer = setTimeout(() => void flush(), delay);
  };

  const failed = (retryAfter: number | undefined) => {
    failures += 1;
    if (noteTimer === undefined) {
      noteTimer = setTimeout(() => {
        if (!stopped) options.onUnsent(true);
      }, options.noteAfter);
    }
    const delay = Math.max((retryAfter ?? 0) * 1000, options.retryDelay(failures) ?? options.slowRetry);
    blockedUntil = Date.now() + delay;
    schedule(delay);
  };

  const halt = () => {
    halted = true;
    clearTimeout(timer);
    clearTimeout(noteTimer);
    noteTimer = undefined;
  };

  const succeeded = (version: number, leftBefore: number) => {
    failures = 0;
    blockedUntil = 0;
    sent = version;
    clearTimeout(noteTimer);
    noteTimer = undefined;
    options.onUnsent(false);
    const left = options.leftover();
    if (made !== sent || (left > 0 && left < leftBefore)) schedule(options.pushDelay);
  };

  const flush = (leaving = false): Promise<boolean> => {
    if (running) return running;
    if (halted) return Promise.resolve(false);
    clearTimeout(timer);
    const version = made;
    const leftBefore = options.leftover();
    running = options
      .push(leaving)
      .catch(() => FAILED)
      .then((result) => {
        running = null;
        if (stopped) return result.ok;
        if (result.ok) succeeded(version, leftBefore);
        else if (result.halt) halt();
        else failed(result.retryAfter);
        return result.ok;
      });
    return running;
  };

  return {
    change() {
      made += 1;
      if (running || failures > 0) return;
      schedule(options.pushDelay);
    },
    nudge() {
      if (!stopped && !running && !blocked() && needed()) void flush();
    },
    leave() {
      if (!stopped && !running && !blocked() && needed()) void flush(true);
    },
    flush: () => flush(),
    async finish() {
      clearTimeout(timer);
      if (running) await running;
      if (!stopped && !blocked() && needed()) await flush();
      clearTimeout(timer);
    },
    needed,
    resume() {
      halted = false;
      failures = 0;
      blockedUntil = 0;
      void flush();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(noteTimer);
    },
  };
}
