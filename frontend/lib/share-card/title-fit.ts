import { HTML_LANG, type Locale } from "@/i18n/locales";
import { hyphenateGerman } from "@/lib/hyphenate-de";
import { measureWith, type Measure } from "./font-metrics";

export type TitleLayout = "side" | "scene";

export interface FittedTitle {
  lines: string[];
  size: number;
  lineHeight: number;
  left: number;
  top: number;
  horizon: number;
}

interface Piece {
  text: string;
  gap: boolean;
  soft?: boolean;
}

interface SizedPieces {
  space: number;
  pieces: (Piece & { width: number; tail: number })[];
}

interface Slot {
  top: number;
  bottom: number;
}

export const SIDE_LIMB = { x: -250, y: 315, radius: 750 } as const;
export const SCENE_LIMB = { x: 300, radius: 1300 } as const;
export const SCENE_HORIZONS = [446, 384, 330] as const;

const LEFT = 52;
const EDGE_GAP = 26;
const SIDE_CENTER = 262;
const SIDE_ROOM = 440;
const SIDE_LARGEST = [112, 92, 80, 66, 54] as const;
const SIDE_SMALLEST = 34;
const SCENE_BOTTOM = 578;
const SCENE_LARGEST = [72, 60, 46] as const;
const SCENE_SMALLEST = [50, 40, 26] as const;
const STEP = 2;
const LATIN_LEADING = 1.06;
const COMFORTABLE = 46;
const WORTH_SPLITTING = 1.2;
const MOST_LETTERS = 160;
const BALANCE = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1] as const;
const UNSPACED: ReadonlySet<Locale> = new Set(["jpn", "chs", "cht", "tha"]);
const LINE_HEIGHT: Partial<Record<Locale, number>> = { vie: 1.26, tha: 1.4, jpn: 1.2, chs: 1.2, cht: 1.2, kor: 1.2 };
const CLOSING = /^[\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々]/u;
const OPENING = /[\p{Ps}\p{Pi}]$/u;
const SHY = "\u00ad";

export function sideEdge(y: number): number {
  return SIDE_LIMB.x + Math.sqrt(Math.max(SIDE_LIMB.radius ** 2 - (y - SIDE_LIMB.y) ** 2, 0));
}

export function sceneEdge(y: number, horizon: number): number {
  const drop = horizon + SCENE_LIMB.radius - y;
  return SCENE_LIMB.x + Math.sqrt(Math.max(SCENE_LIMB.radius ** 2 - drop ** 2, 0));
}

export function sideLineRoom({ top, bottom }: Slot): number {
  return Math.min(sideEdge(top), sideEdge(bottom)) - EDGE_GAP - LEFT;
}

export function sceneLineRoom({ top, bottom }: Slot, horizon: number): number {
  return sceneEdge(top + (bottom - top) * 0.2, horizon) - EDGE_GAP - LEFT;
}

function joined(pieces: readonly Piece[]): string {
  const text = pieces.map((piece, at) => (at > 0 && piece.gap ? ` ${piece.text}` : piece.text)).join("");
  return pieces.at(-1)?.soft ? `${text}-` : text;
}

function sized(pieces: readonly Piece[], measure: Measure): SizedPieces {
  const hyphen = measure("-");
  return {
    space: measure(" "),
    pieces: pieces.map((piece) => ({
      ...piece,
      width: measure(piece.text),
      tail: piece.soft ? hyphen : 0,
    })),
  };
}

function wordPieces(word: string): Piece[] {
  return word
    .split(/(?<=[^\s-]{2}[-–—/])(?=[^\s-]{2})/u)
    .map((text, at) => ({ text, gap: at === 0 }));
}

function unspacedPieces(title: string, locale: Locale): Piece[] {
  const segments = [...new Intl.Segmenter(HTML_LANG[locale], { granularity: "word" }).segment(title)];
  const pieces: Piece[] = [];
  let gap = false;
  for (const { segment } of segments) {
    if (!segment.trim()) {
      gap = true;
      continue;
    }
    const last = pieces.at(-1);
    if (last && !gap && (CLOSING.test(segment) || OPENING.test(last.text))) last.text += segment;
    else pieces.push({ text: segment, gap });
    gap = false;
  }
  return pieces;
}

function piecesOf(title: string, locale: Locale): Piece[] {
  if (UNSPACED.has(locale)) return unspacedPieces(title, locale);
  return title.split(/\s+/).filter(Boolean).flatMap(wordPieces);
}

function fill({ pieces, space }: SizedPieces, rooms: readonly number[]): string[] | null {
  const lines: Piece[][] = [];
  let line: Piece[] = [];
  let used = 0;
  for (const piece of pieces) {
    const added = (piece.gap && line.length > 0 ? space : 0) + piece.width;
    if (line.length > 0 && used + added + piece.tail > rooms[lines.length]) {
      lines.push(line);
      line = [];
      used = 0;
    }
    if (lines.length >= rooms.length || piece.width + piece.tail > rooms[lines.length]) return null;
    used += line.length > 0 ? added : piece.width;
    line.push(piece);
  }
  if (line.length > 0) lines.push(line);
  return lines.length === rooms.length ? lines.map(joined) : null;
}

function balanced(pieces: SizedPieces, rooms: readonly number[]): string[] | null {
  for (const share of BALANCE) {
    const lines = fill(pieces, rooms.map((room) => room * share));
    if (lines) return lines;
  }
  return null;
}

function slots(top: number, count: number, lineHeight: number): Slot[] {
  return Array.from({ length: count }, (_, at) => ({
    top: top + at * lineHeight,
    bottom: top + (at + 1) * lineHeight,
  }));
}

function fitSide(pieces: SizedPieces, leading: number): FittedTitle | null {
  for (let size: number = SIDE_LARGEST[0]; size >= SIDE_SMALLEST; size -= STEP) {
    const lineHeight = size * leading;
    for (const [at, largest] of SIDE_LARGEST.entries()) {
      const count = at + 1;
      const height = count * lineHeight;
      if (size > largest || height > SIDE_ROOM) continue;
      const top = SIDE_CENTER - height / 2;
      const rooms = slots(top, count, lineHeight).map((slot) => sideLineRoom(slot) / size);
      const lines = balanced(pieces, rooms);
      if (lines) return { lines, size, lineHeight, left: LEFT, top, horizon: 0 };
    }
  }
  return null;
}

function fitScene(pieces: SizedPieces, leading: number): FittedTitle | null {
  for (const [at, horizon] of SCENE_HORIZONS.entries()) {
    const count = at + 1;
    for (let size: number = SCENE_LARGEST[at]; size >= SCENE_SMALLEST[at]; size -= STEP) {
      const lineHeight = size * leading;
      const top = SCENE_BOTTOM - count * lineHeight;
      const rooms = slots(top, count, lineHeight).map((slot) => sceneLineRoom(slot, horizon) / size);
      const lines = balanced(pieces, rooms);
      if (lines) return { lines, size, lineHeight, left: LEFT, top, horizon };
    }
  }
  return null;
}

function syllablePieces(pieces: readonly Piece[]): Piece[] {
  return pieces.flatMap((piece) =>
    hyphenateGerman(piece.text)
      .split(SHY)
      .map((text, at, all) => ({ text, gap: at === 0 && piece.gap, soft: at < all.length - 1 && !text.endsWith("-") })),
  );
}

function letterPieces(pieces: readonly Piece[]): Piece[] {
  return pieces.flatMap((piece) => [...piece.text].map((text, at) => ({ text, gap: at === 0 && piece.gap })));
}

export function plainTitle(title: string): string {
  return title.replace(/\u2011/g, "-").replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
}

export function fitTitle(layout: TitleLayout, title: string, locale: Locale, fonts: readonly ArrayBuffer[]): FittedTitle {
  const measure = measureWith(fonts);
  const leading = LINE_HEIGHT[locale] ?? LATIN_LEADING;
  const fit = (pieces: readonly Piece[]) =>
    layout === "side" ? fitSide(sized(pieces, measure), leading) : fitScene(sized(pieces, measure), leading);
  const words = piecesOf(plainTitle(title), locale);
  const whole = fit(words);
  if (whole && (whole.size >= COMFORTABLE || locale !== "deu")) return whole;
  const split = locale === "deu" ? fit(syllablePieces(words)) : null;
  if (split && (!whole || split.size >= whole.size * WORTH_SPLITTING)) return split;
  if (whole) return whole;
  const letters = letterPieces(words).slice(0, MOST_LETTERS + 1);
  const uncut = letters.length <= MOST_LETTERS ? fit(letters) : null;
  if (uncut) return uncut;
  let kept: FittedTitle | null = null;
  let low = 1;
  let high = letters.length;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const fitted = fit([...letters.slice(0, middle), { text: "…", gap: false }]);
    if (fitted) {
      kept = fitted;
      low = middle + 1;
    } else high = middle - 1;
  }
  return (
    kept ?? {
      lines: [],
      size: SIDE_SMALLEST,
      lineHeight: SIDE_SMALLEST * leading,
      left: LEFT,
      top: SIDE_CENTER,
      horizon: SCENE_HORIZONS[0],
    }
  );
}
