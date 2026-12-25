import {
  PIECES_MAX,
  QTY_MAX,
  TITLE_MAX,
  isPieceRef,
  mergeFoundPieces,
  type BlueprintPiece,
} from "./blueprints";
import { tidyText } from "./friend-card";

export const CHECKLISTS_MAX = 20;
export const CHECKLIST_CODE_MAX = 40;
const NAME_LENGTH_MAX = 80;
const ID = /^[a-z0-9][a-z0-9-]{7,39}$/i;

export interface ChecklistPiece extends BlueprintPiece {
  name: string;
}

export interface ChecklistSource {
  type: "own" | "minicorner";
  id: string;
}

export type PieceCounts = Readonly<Record<string, number>>;

export interface Checklist {
  id: string;
  title: string;
  code: string;
  source: ChecklistSource;
  pieces: ChecklistPiece[];
  have: PieceCounts;
  earlier: PieceCounts;
  createdAt: string;
  updatedAt: string;
}

export type Checklists = Readonly<Record<string, Checklist>>;

export interface ChecklistDraft {
  title: string;
  code: string;
  pieces: ChecklistPiece[];
}

export const EMPTY_DRAFT: ChecklistDraft = { title: "", code: "", pieces: [] };

export function isChecklistId(value: string): boolean {
  return ID.test(value);
}

export function cleanTitle(value: unknown): string {
  return typeof value === "string" ? [...tidyText(value)].slice(0, TITLE_MAX).join("") : "";
}

export function cleanCode(value: unknown): string {
  return typeof value === "string" ? tidyText(value).slice(0, CHECKLIST_CODE_MAX) : "";
}

function wholeBetween(value: unknown, least: number, most: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(most, Math.max(least, Math.floor(value)));
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePieces(value: unknown): ChecklistPiece[] {
  const pieces = new Map<string, ChecklistPiece>();
  for (const entry of Array.isArray(value) ? value : []) {
    const piece = record(entry);
    const ref = piece?.ref;
    const qty = wholeBetween(piece?.qty, 1, QTY_MAX);
    if (typeof ref !== "string" || !isPieceRef(ref) || qty === null || pieces.has(ref)) continue;
    if (pieces.size >= PIECES_MAX) break;
    pieces.set(ref, {
      ref,
      qty,
      name: typeof piece?.name === "string" ? piece.name.slice(0, NAME_LENGTH_MAX) : "",
    });
  }
  return [...pieces.values()];
}

function countsWithin(value: unknown, pieces: readonly ChecklistPiece[]): Record<string, number> {
  const counts = record(value) ?? {};
  const kept: Record<string, number> = {};
  for (const piece of pieces) {
    const count = Object.hasOwn(counts, piece.ref) ? wholeBetween(counts[piece.ref], 0, piece.qty) : null;
    if (count) kept[piece.ref] = count;
  }
  return kept;
}

function parseChecklist(id: string, value: unknown): Checklist | null {
  const list = record(value);
  if (!list || !isChecklistId(id)) return null;
  const pieces = parsePieces(list.pieces);
  if (pieces.length === 0) return null;
  const source = record(list.source);
  const createdAt = typeof list.createdAt === "string" ? list.createdAt : "";
  return {
    id,
    title: cleanTitle(list.title),
    code: cleanCode(list.code),
    source: {
      type: source?.type === "minicorner" ? "minicorner" : "own",
      id: typeof source?.id === "string" ? source.id.slice(0, NAME_LENGTH_MAX) : "",
    },
    pieces,
    have: countsWithin(list.have, pieces),
    earlier: countsWithin(list.earlier, pieces),
    createdAt,
    updatedAt: typeof list.updatedAt === "string" ? list.updatedAt : createdAt,
  };
}

function parseJson(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    return record(JSON.parse(raw)) ?? {};
  } catch {
    return {};
  }
}

export function parseChecklists(raw: string | null): Checklists {
  const lists: Record<string, Checklist> = {};
  let count = 0;
  for (const [id, value] of Object.entries(parseJson(raw))) {
    const list = parseChecklist(id, value);
    if (!list) continue;
    if (count >= CHECKLISTS_MAX) break;
    lists[id] = list;
    count += 1;
  }
  return lists;
}

export function parseDraft(raw: string | null): ChecklistDraft {
  const draft = parseJson(raw);
  return { title: cleanTitle(draft.title), code: cleanCode(draft.code), pieces: parsePieces(draft.pieces) };
}

export function newestFirst(lists: Checklists): Checklist[] {
  return Object.values(lists).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function defaultTitle(lists: Checklists, numbered: (number: number) => string): string {
  const taken = new Set(Object.values(lists).map((list) => list.title));
  let number = 1;
  while (number <= CHECKLISTS_MAX && taken.has(numbered(number))) number += 1;
  return numbered(number);
}

export function countOf(counts: PieceCounts, piece: BlueprintPiece): number {
  return Math.min(piece.qty, Object.hasOwn(counts, piece.ref) ? counts[piece.ref] : 0);
}

export function progressOf(list: Pick<Checklist, "pieces" | "have">): { have: number; need: number } {
  return list.pieces.reduce(
    (sum, piece) => ({ have: sum.have + countOf(list.have, piece), need: sum.need + piece.qty }),
    { have: 0, need: 0 },
  );
}

function withCount(counts: PieceCounts, ref: string, count: number): PieceCounts {
  const next = { ...counts };
  if (count > 0) next[ref] = count;
  else delete next[ref];
  return next;
}

function pieceIn(list: Checklist, ref: string): ChecklistPiece | undefined {
  return list.pieces.find((piece) => piece.ref === ref);
}

export function setHave(list: Checklist, ref: string, count: number): Checklist {
  const piece = pieceIn(list, ref);
  if (!piece) return list;
  return {
    ...list,
    have: withCount(list.have, ref, wholeBetween(count, 0, piece.qty) ?? 0),
    earlier: withCount(list.earlier, ref, 0),
  };
}

export function tickPiece(list: Checklist, ref: string, ticked: boolean): Checklist {
  const piece = pieceIn(list, ref);
  if (!piece) return list;
  const count = countOf(list.have, piece);
  if (ticked === count >= piece.qty) return list;
  if (!ticked) return setHave(list, ref, Math.min(piece.qty - 1, countOf(list.earlier, piece)));
  return {
    ...list,
    have: withCount(list.have, ref, piece.qty),
    earlier: withCount(list.earlier, ref, count),
  };
}

export function withPieces(list: Checklist, pieces: ChecklistPiece[]): Checklist {
  if (pieces.length === 0) return list;
  return {
    ...list,
    pieces,
    have: countsWithin(list.have, pieces),
    earlier: countsWithin(list.earlier, pieces),
  };
}

export function addNamedPiece(pieces: readonly ChecklistPiece[], ref: string, name: string): ChecklistPiece[] {
  if (pieces.some((piece) => piece.ref === ref)) {
    return pieces.map((piece) =>
      piece.ref === ref ? { ...piece, qty: Math.min(QTY_MAX, piece.qty + 1) } : piece,
    );
  }
  if (pieces.length >= PIECES_MAX) return [...pieces];
  return [...pieces, { ref, qty: 1, name }];
}

export interface ScanMerge {
  pieces: ChecklistPiece[];
  added: number;
  repeated: number;
  leftOut: number;
}

export function mergeScan(
  pieces: readonly ChecklistPiece[],
  found: readonly BlueprintPiece[],
  nameOf: (ref: string) => string,
): ScanMerge {
  const names = new Map(pieces.map((piece) => [piece.ref, piece.name]));
  const merged = mergeFoundPieces(pieces, found);
  const kept = merged.slice(0, Math.max(pieces.length, PIECES_MAX));
  return {
    pieces: kept.map(({ ref, qty }) => ({ ref, qty, name: names.get(ref) ?? nameOf(ref) })),
    added: kept.length - pieces.length,
    repeated: new Set(found.map((piece) => piece.ref).filter((ref) => names.has(ref))).size,
    leftOut: merged.length - kept.length,
  };
}
