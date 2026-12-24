import type { SerialQueue } from "@/lib/passport-queue";

export type SaveResult<R> = { kind: "saved"; value: R } | { kind: "failed" } | { kind: "skipped" };

export interface DraftBox<D> {
  get: () => D;
  set: (update: (now: D) => D) => void;
}

export interface SaveFlow<D> {
  quick: <R>(changes: Partial<D>, save: (live: Partial<D>) => Promise<SaveResult<R>>) => Promise<SaveResult<R>>;
  full: <R>(
    save: (draft: D) => Promise<SaveResult<R>>,
    adopt: (value: R, unsettled: Partial<D>) => void,
  ) => Promise<SaveResult<R>>;
}

export function saveFlow<D extends object>(box: DraftBox<D>, queue: SerialQueue): SaveFlow<D> {
  const unsettled: Partial<D> = {};
  const settled: Partial<D> = {};
  const latest = new Map<keyof D, number>();
  let counter = 0;
  return {
    quick(changes, save) {
      const keys = Object.keys(changes) as (keyof D)[];
      counter += 1;
      const mine = counter;
      const now = box.get();
      for (const key of keys) {
        if (!(key in unsettled)) settled[key] = now[key];
        latest.set(key, mine);
      }
      Object.assign(unsettled, changes);
      box.set((current) => ({ ...current, ...changes }));
      const finish = () => {
        for (const key of keys) {
          if (latest.get(key) === mine) {
            delete unsettled[key];
            delete settled[key];
            latest.delete(key);
          }
        }
      };
      return queue(async () => {
        const live: Partial<D> = {};
        for (const key of keys) if (latest.get(key) === mine) live[key] = changes[key];
        if (Object.keys(live).length === 0) return { kind: "skipped" };
        let result: Awaited<ReturnType<typeof save>>;
        try {
          result = await save(live);
        } catch {
          result = { kind: "failed" };
        }
        if (result.kind === "failed") {
          box.set((current) => {
            const next = { ...current };
            for (const key of Object.keys(live) as (keyof D)[]) {
              if (current[key] === live[key]) next[key] = settled[key] as D[keyof D];
            }
            return next;
          });
        }
        finish();
        return result;
      });
    },
    full(save, adopt) {
      return queue(async () => {
        const result = await save(box.get());
        if (result.kind === "saved") adopt(result.value, { ...unsettled });
        return result;
      });
    },
  };
}
