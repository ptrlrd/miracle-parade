const BREAKING_SPACE = / /g;
export const NO_BREAK_SPACE = "\u00a0";

export function unbroken(text: string): string {
  return text.replace(BREAKING_SPACE, NO_BREAK_SPACE);
}

export function sizeText({ w, h }: { w: number; h: number }, tiles: string): string {
  return unbroken(`${w} × ${h} ${tiles}`);
}
