export const MEMO_BLOCK_SIZE = 25;

export function splitMemoBlocks<T>(
  rows: readonly T[],
  isGate: (row: T) => boolean,
  size = MEMO_BLOCK_SIZE,
): T[][] {
  const blocks: T[][] = [];
  for (const row of rows) {
    const open = blocks.at(-1);
    if (!open || isGate(row) || open.length >= size) blocks.push([row]);
    else open.push(row);
  }
  return blocks;
}

export function fillTemplate(
  template: string,
  values: Record<string, string | number>,
): string {
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

export interface MemoGate {
  number: number;
  gate?: string;
}

export function gateAhead<T extends MemoGate>(
  steps: readonly T[],
  nextNumber: number,
  reach = 2,
): T | undefined {
  return steps.find(
    (step) =>
      step.gate !== undefined &&
      step.number >= nextNumber &&
      step.number - nextNumber <= reach,
  );
}

export function keysUpTo(
  steps: readonly { key: string; number: number }[],
  number: number,
): string[] {
  return steps.filter((step) => step.number <= number).map((step) => step.key);
}

export function memoMatches(
  step: { title: string; number: number; neighbors?: { name: string }[] },
  needle: string,
): boolean {
  if (needle === "") return true;
  const numbered = /^#?(\d+)$/.exec(needle);
  if (numbered) return Number(numbered[1]) === step.number;
  return (
    step.title.toLowerCase().includes(needle) ||
    (step.neighbors ?? []).some((neighbor) =>
      neighbor.name.toLowerCase().includes(needle),
    )
  );
}

export function clampMemoNumber(value: string, total: number): number | null {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(parsed, total);
}
