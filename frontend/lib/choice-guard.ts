export interface ChoiceState<T> {
  pending: T | null;
  failed: boolean;
}

export function createChoiceGuard<T>(notify: (state: ChoiceState<T>) => void) {
  let busy = false;
  return async function choose(next: T, current: T, save: (value: T) => Promise<boolean>): Promise<boolean> {
    if (busy || next === current) return false;
    busy = true;
    notify({ pending: next, failed: false });
    let saved = false;
    try {
      saved = await save(next);
    } catch {
      saved = false;
    }
    busy = false;
    notify({ pending: null, failed: !saved });
    return saved;
  };
}
