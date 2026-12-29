export interface FontMetrics {
  advance: (codePoint: number) => number | null;
}

type GlyphFinder = (codePoint: number) => number;

function tableOffsets(view: DataView): Map<string, number> {
  const offsets = new Map<string, number>();
  const count = view.getUint16(4);
  for (let at = 0; at < count; at += 1) {
    const record = 12 + at * 16;
    const tag = String.fromCharCode(...[0, 1, 2, 3].map((byte) => view.getUint8(record + byte)));
    offsets.set(tag, view.getUint32(record + 8));
  }
  return offsets;
}

function segmentedGlyphs(view: DataView, start: number): GlyphFinder {
  const segments = view.getUint16(start + 6) / 2;
  const ends = start + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const ranges = deltas + segments * 2;
  return (codePoint) => {
    if (codePoint > 0xffff) return 0;
    for (let at = 0; at < segments; at += 1) {
      if (view.getUint16(ends + at * 2) < codePoint) continue;
      const first = view.getUint16(starts + at * 2);
      if (first > codePoint) return 0;
      const delta = view.getUint16(deltas + at * 2);
      const range = view.getUint16(ranges + at * 2);
      if (range === 0) return (codePoint + delta) & 0xffff;
      const glyph = view.getUint16(ranges + at * 2 + range + (codePoint - first) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
}

function groupedGlyphs(view: DataView, start: number): GlyphFinder {
  const groups = view.getUint32(start + 12);
  return (codePoint) => {
    for (let at = 0; at < groups; at += 1) {
      const group = start + 16 + at * 12;
      if (view.getUint32(group + 4) < codePoint) continue;
      const first = view.getUint32(group);
      return first > codePoint ? 0 : view.getUint32(group + 8) + codePoint - first;
    }
    return 0;
  };
}

function glyphFinders(view: DataView, cmap: number): GlyphFinder[] {
  const count = view.getUint16(cmap + 2);
  const seen = new Set<number>();
  return Array.from({ length: count }, (_, at) => cmap + view.getUint32(cmap + 4 + at * 8 + 4)).flatMap((start) => {
    if (seen.has(start)) return [];
    seen.add(start);
    const format = view.getUint16(start);
    if (format === 4) return [segmentedGlyphs(view, start)];
    return format === 12 ? [groupedGlyphs(view, start)] : [];
  });
}

export function readFontMetrics(data: ArrayBuffer): FontMetrics | null {
  try {
    const view = new DataView(data);
    const tables = tableOffsets(view);
    const [head, hhea, hmtx, cmap] = ["head", "hhea", "hmtx", "cmap"].map((tag) => tables.get(tag));
    if (head === undefined || hhea === undefined || hmtx === undefined || cmap === undefined) return null;
    const unitsPerEm = view.getUint16(head + 18);
    const longMetrics = view.getUint16(hhea + 34);
    const finders = glyphFinders(view, cmap);
    return {
      advance: (codePoint) => {
        for (const find of finders) {
          const glyph = find(codePoint);
          if (glyph > 0) return view.getUint16(hmtx + Math.min(glyph, longMetrics - 1) * 4) / unitsPerEm;
        }
        return null;
      },
    };
  } catch {
    return null;
  }
}

const known = new WeakMap<ArrayBuffer, FontMetrics | null>();

export function metricsOf(data: ArrayBuffer): FontMetrics | null {
  const found = known.get(data);
  if (found !== undefined) return found;
  const read = readFontMetrics(data);
  known.set(data, read);
  return read;
}

export type Measure = (text: string) => number;

const MARK = /\p{M}/u;
const WIDE_FROM = 0x2e7f;

function guessedAdvance(char: string): number {
  if (MARK.test(char)) return 0;
  return char.codePointAt(0)! > WIDE_FROM ? 1 : 0.7;
}

export function measureWith(fonts: readonly ArrayBuffer[]): Measure {
  const metrics = fonts.flatMap((font) => metricsOf(font) ?? []);
  return (text) =>
    [...text].reduce((sum, char) => {
      for (const font of metrics) {
        const advance = font.advance(char.codePointAt(0)!);
        if (advance !== null) return sum + advance;
      }
      return sum + guessedAdvance(char);
    }, 0);
}
