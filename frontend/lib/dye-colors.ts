export type DyePart = { text: string } | { label?: string; colors: { code: string; n: number | null; count: number }[] };

const CODE = /#[0-9a-f]{6}(?![0-9a-f])/i;
const CODE_RUN = /((?:#[0-9a-f]{6}(?![0-9a-f])[,\s]*)+)/i;
const LOOSE_STOP = /^[.,;]\s*/;
const LAST_WORD = /^([\s\S]*?)(\S+)$/;

export function hasDyeCode(value: string): boolean {
  return CODE.test(value);
}

export interface DyeArea {
  n: number;
  colors: { code: string; start: boolean }[];
}

const AREA = /Area (\d+):((?:\s*#[0-9a-f]{6}(?![0-9a-f]),?)+)\s*\(starts (#[0-9a-f]{6})\)/gi;
const SHARED_PALETTE = /each with the same \d+ colors:((?:\s*#[0-9a-f]{6}(?![0-9a-f]),?)+)\.\s*Starting colors by area:(.*)$/i;
const AREA_START = /(\d+):\s*(#[0-9a-f]{6})(?![0-9a-f])/gi;

function dyeArea(n: string, palette: string, first: string): DyeArea {
  return {
    n: Number(n),
    colors: (palette.match(new RegExp(CODE, "gi")) ?? []).map((code) => ({
      code,
      start: code.toLowerCase() === first.toLowerCase(),
    })),
  };
}

export function dyeAreas(value: string): DyeArea[] {
  const [, palette, starts] = SHARED_PALETTE.exec(value) ?? [];
  if (palette && starts) return [...starts.matchAll(AREA_START)].map(([, n, first]) => dyeArea(n, palette, first));
  return [...value.matchAll(AREA)].map(([, n, own, first]) => dyeArea(n, own, first));
}

export function dyeParts(value: string): DyePart[] {
  let palette: string[] = [];
  const codesIn = (piece: string | undefined): string[] => piece?.match(new RegExp(CODE, "gi")) ?? [];
  let label = "";
  return value.split(CODE_RUN).flatMap((piece, at, pieces): DyePart[] => {
    if (at % 2 === 0) {
      const whole = (at > 0 ? piece.replace(LOOSE_STOP, "") : piece).trim();
      const [, before, last] = (codesIn(pieces[at + 1]).length === 1 && LAST_WORD.exec(whole)) || ["", whole, ""];
      const text = before.trim();
      label = last;
      return text ? [{ text }] : [];
    }
    const codes = codesIn(piece);
    if (codes.length > 1) palette = codes.map((code) => code.toLowerCase());
    return [
      {
        ...(label ? { label } : {}),
        colors: codes.map((code, index) => {
          const found = codes.length > 1 ? index : palette.indexOf(code.toLowerCase());
          return { code, n: found < 0 ? null : found + 1, count: codes.length };
        }),
      },
    ];
  });
}
