import { clothingNumber, type CharacterManifest, type CharacterPiece, type CharacterSkin, type LookColor } from "./character";
import type { LookScan, LookScanItem } from "./editor-api";

export type ScanHow = "name" | "icon" | "visual" | "color";

export interface ScanSwatch {
  key: LookColor;
  id: string;
  color: string;
}

export interface ScanRow {
  key: string;
  how: ScanHow;
  kind: "set" | "piece" | "skin" | "color";
  label: string;
  seen: string;
  sure: boolean;
  confidence: number;
  pieces: CharacterPiece[];
  choices: CharacterPiece[];
  outer: boolean;
  partial: { found: number; total: number } | null;
  swatch: ScanSwatch | null;
  slots: string[];
  checked: boolean;
}

export const SCAN_PICTURES_MAX = 6;
export const SCAN_PICTURE_CHARS_MAX = 1_000_000;

const SLOT_OF_CATEGORY: Record<string, string> = {
  hair: "hair",
  eyes: "eyes",
  eyebrows: "eyebrows",
  top: "top",
  bottom: "bottom",
  dress: "dress",
  socks: "socks",
  shoes: "shoes",
  hat: "hat",
};

function pieceFor(manifest: CharacterManifest, ref: string): CharacterPiece | null {
  const id = clothingNumber(ref);
  return id === null ? null : (manifest.pieces[String(id)] ?? null);
}

function candidatePieces(manifest: CharacterManifest, item: LookScanItem): CharacterPiece[] {
  const wanted = SLOT_OF_CATEGORY[item.slot];
  const refs = [...item.refs, ...item.alternatives.map((other) => other.ref)];
  const found: CharacterPiece[] = [];
  for (const ref of refs) {
    const piece = pieceFor(manifest, ref);
    if (piece && (!wanted || piece.slot === wanted) && !found.includes(piece)) found.push(piece);
  }
  return found;
}

function rgb(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function nearestSwatch(swatches: readonly CharacterSkin[], hex: string): CharacterSkin | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const want = rgb(hex);
  let best: CharacterSkin | null = null;
  let bestDistance = Infinity;
  for (const swatch of swatches) {
    const have = rgb(swatch.color);
    const distance = (want[0] - have[0]) ** 2 + (want[1] - have[1]) ** 2 + (want[2] - have[2]) ** 2;
    if (distance < bestDistance) {
      best = swatch;
      bestDistance = distance;
    }
  }
  return best;
}

export function skinSwatch(manifest: CharacterManifest, number: number): CharacterSkin | null {
  return (
    manifest.skins.find((skin) => /^#\s*(\d+)$/.exec(skin.name.eng ?? "")?.[1] === String(number)) ?? null
  );
}

function slotsOf(pieces: readonly CharacterPiece[]): string[] {
  return [...new Set(pieces.map((piece) => piece.slot))];
}

function itemRow(manifest: CharacterManifest, item: LookScanItem, index: number): ScanRow {
  const how = item.how;
  const base = {
    key: `${item.slot}:${index}`,
    how,
    label: item.label,
    seen: item.name,
    sure: item.sure,
    confidence: item.confidence,
    swatch: null,
    outer: item.layer === "outer",
    partial: null,
  };
  if (item.setPieces) {
    const pieces = item.setPieces
      .map((ref) => pieceFor(manifest, ref))
      .filter((piece): piece is CharacterPiece => piece !== null);
    const whole = pieces.length === item.setPieces.length;
    return {
      ...base,
      kind: "set",
      sure: item.sure && whole,
      partial: whole ? null : { found: pieces.length, total: item.setPieces.length },
      pieces,
      choices: [],
      slots: slotsOf(pieces),
      checked: item.sure && whole && pieces.length > 0,
    };
  }
  const choices = candidatePieces(manifest, item);
  const pieces = choices.slice(0, 1);
  return {
    ...base,
    kind: "piece",
    pieces,
    choices,
    slots: slotsOf(pieces),
    checked: item.sure && !base.outer && pieces.length > 0,
  };
}

export function scanRows(manifest: CharacterManifest, found: LookScan): ScanRow[] {
  const rows = found.items.map((item, index) => itemRow(manifest, item, index));
  if (found.skin !== null) {
    const skin = skinSwatch(manifest, found.skin);
    rows.push({
      key: "skin",
      how: "name",
      kind: "skin",
      label: `#${found.skin}`,
      seen: `#${found.skin}`,
      sure: skin !== null,
      confidence: 0.95,
      pieces: [],
      choices: [],
      outer: false,
      partial: null,
      swatch: skin ? { key: "skin", id: skin.id, color: skin.color } : null,
      slots: [],
      checked: skin !== null,
    });
  }
  for (const [index, color] of found.colors.entries()) {
    const target: LookColor = color.target === "hair" ? "hair_color" : "eye_color";
    const near = nearestSwatch(color.target === "hair" ? manifest.hairColors : manifest.eyeColors, color.hex);
    rows.push({
      key: `${target}:${index}`,
      how: "color",
      kind: "color",
      label: color.hex,
      seen: color.hex,
      sure: false,
      confidence: 0.4,
      slots: [color.target],
      pieces: [],
      choices: [],
      outer: false,
      partial: null,
      swatch: near ? { key: target, id: near.id, color: near.color } : null,
      checked: false,
    });
  }
  return rows;
}

export function defaultChecked(rows: readonly ScanRow[]): Set<string> {
  return new Set(rows.filter((row) => row.checked).map((row) => row.key));
}

export function piecesToWear(rows: readonly ScanRow[], checked: ReadonlySet<string>): CharacterPiece[] {
  const bySlot = new Map<string, CharacterPiece>();
  for (const row of rows) {
    if (!checked.has(row.key)) continue;
    for (const piece of row.pieces) {
      bySlot.delete(piece.slot);
      bySlot.set(piece.slot, piece);
    }
  }
  return [...bySlot.values()];
}

export function swatchesToSet(rows: readonly ScanRow[], checked: ReadonlySet<string>): ScanSwatch[] {
  return rows.filter((row) => row.swatch && checked.has(row.key)).map((row) => row.swatch as ScanSwatch);
}

export function withPicks(rows: readonly ScanRow[], picks: Readonly<Record<string, number>>): ScanRow[] {
  return rows.map((row) => {
    const choice = row.choices[picks[row.key] ?? 0];
    return choice ? { ...row, pieces: [choice], slots: [choice.slot] } : row;
  });
}

export function toggledRows(rows: readonly ScanRow[], checked: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(checked);
  if (next.delete(key)) return next;
  next.add(key);
  const taken = new Set(rows.find((row) => row.key === key && row.kind === "piece")?.slots ?? []);
  for (const other of rows) {
    if (other.key !== key && other.kind === "piece" && other.slots.some((slot) => taken.has(slot))) {
      next.delete(other.key);
    }
  }
  return next;
}

export function changedCount(
  rows: readonly ScanRow[],
  checked: ReadonlySet<string>,
  picks: Readonly<Record<string, number>> = {},
): number {
  return rows.filter((row) => {
    const on = checked.has(row.key);
    return row.checked !== on || (on && (picks[row.key] ?? 0) > 0);
  }).length;
}

export function isUnresolved(row: ScanRow): boolean {
  return row.pieces.length === 0 && row.swatch === null;
}
