const SYMBOL_RUN =
  /(?:[\p{Extended_Pictographic}\p{So}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}](?:[\ufe0f\u200d\u20e3]|[\p{Extended_Pictographic}\p{So}\u{1f3fb}-\u{1f3ff}])*|[\ufe0f\u200d\u20e3])+/gu;
const SYMBOL_STAND_IN = "\u2022";
const LATIN_LIMIT = 0x2af;

export function withoutSymbols(text: string): string {
  return text.replace(SYMBOL_RUN, (run) => (run.codePointAt(0)! > LATIN_LIMIT ? SYMBOL_STAND_IN : run));
}

const RENDER_DEADLINE_MS = 15_000;

export function withinDeadline<T>(work: Promise<T>, limit = RENDER_DEADLINE_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("Card render took too long")), limit);
  });
  work.catch(() => undefined);
  return Promise.race([work, expired]).finally(() => clearTimeout(timer));
}
