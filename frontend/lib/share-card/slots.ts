export class TooBusy extends Error {}

export interface Slots {
  run: <T>(work: () => Promise<T>, mostWaiting?: number) => Promise<T>;
}

export function createSlots(most: number): Slots {
  let running = 0;
  const waiting: (() => void)[] = [];
  return {
    async run(work, mostWaiting = Infinity) {
      if (running < most) running += 1;
      else if (waiting.length >= mostWaiting) throw new TooBusy("Too many cards waiting");
      else await new Promise<void>((resolve) => waiting.push(resolve));
      try {
        return await work();
      } finally {
        const next = waiting.shift();
        if (next) next();
        else running -= 1;
      }
    },
  };
}
