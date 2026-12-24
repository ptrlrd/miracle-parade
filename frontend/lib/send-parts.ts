const MAX_SPLITS = 12;

export interface PartSender<T, R> {
  send: (part: Record<string, T>) => Promise<R>;
  refuses: (error: unknown) => boolean;
  onSent: (part: Record<string, T>) => void;
  onRefused: (part: Record<string, T>) => void;
}

export async function sendInParts<T, R>(all: Readonly<Record<string, T>>, sender: PartSender<T, R>): Promise<R | null> {
  const waiting = [Object.entries(all)];
  let answer: R | null = null;
  let splits = 0;
  while (waiting.length > 0) {
    const entries = waiting.shift()!;
    if (entries.length === 0) continue;
    const part = Object.fromEntries(entries);
    try {
      answer = await sender.send(part);
      sender.onSent(part);
    } catch (error) {
      if (!sender.refuses(error)) throw error;
      if (entries.length === 1 || splits >= MAX_SPLITS) {
        sender.onRefused(part);
        continue;
      }
      splits += 1;
      const middle = Math.ceil(entries.length / 2);
      waiting.unshift(entries.slice(0, middle), entries.slice(middle));
    }
  }
  return answer;
}
