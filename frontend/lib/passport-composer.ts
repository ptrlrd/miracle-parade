export interface Composer<T> {
  run: (key: string, make: () => Promise<T>) => Promise<void>;
  cancel: () => void;
}

export function latestComposer<T>(accept: (value: T, key: string) => void, discard: (value: T) => void): Composer<T> {
  let current = "";
  return {
    async run(key, make) {
      current = key;
      let value: T;
      try {
        value = await make();
      } catch {
        return;
      }
      if (current !== key) {
        discard(value);
        return;
      }
      accept(value, key);
    },
    cancel() {
      current = "";
    },
  };
}

export interface ComposeInputs {
  cardPath: string;
  format: string;
  figure: number;
  hobbies: boolean;
}

export function composeKeyOf(inputs: ComposeInputs): string {
  return `${inputs.cardPath}|${inputs.format}|${inputs.figure}|${inputs.hobbies ? 1 : 0}`;
}
