import type { Locale } from "@/i18n/locales";
import { SERVERS, isServer, type GameServer } from "./daily-reset";
import { tidyText, textError } from "./friend-card";
import { localize } from "./localize";
import type { Localized } from "@/types/game-data";

export const BLUEPRINTS_PATH = "/blueprints";
export const SHARE_PATH = "/blueprints/share";
export const BLUEPRINT_SERVERS = SERVERS;
export const BLUEPRINT_SIZES = ["small", "medium", "large"] as const;
export type BlueprintSize = (typeof BLUEPRINT_SIZES)[number];
export const BLUEPRINT_SORTS = ["liked", "new"] as const;
export type BlueprintSort = (typeof BLUEPRINT_SORTS)[number];
export const PIECE_KINDS = ["furniture", "forage", "crop", "item"] as const;
export const PIECE_GROUPS = ["furniture", "plants", "other"] as const;
export type PieceGroup = (typeof PIECE_GROUPS)[number];

export const TITLE_MAX = 60;
export const NOTE_MAX = 200;
export const CREATOR_MAX = 30;
export const PIECES_MAX = 150;
export const QTY_MAX = 999;
export const PLACES_MAX = 2;
export const STYLES_MAX = 2;
export const PAGE_LAST = 500;
export const PREVIEW_PIECES = 9;
export const IMAGE_MAX_WIDTH = 1600;
export const IMAGE_QUALITIES = [0.85, 0.72, 0.6] as const;
export const IMAGE_CHARS_MAX = 1_900_000;

const SIZE_RANGES: Record<BlueprintSize, [number, number | null]> = {
  small: [0, 15],
  medium: [16, 35],
  large: [36, null],
};
const REF = /^[a-z-]{2,20}\.[A-Za-z0-9_-]{1,40}$/;
const CODE = /^[A-Za-z0-9][A-Za-z0-9-]{2,38}[A-Za-z0-9]$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WHOLE = /^[1-9]\d{0,5}$/;

export interface BlueprintPiece {
  ref: string;
  qty: number;
}

export interface Blueprint {
  id: string;
  server: GameServer;
  title: string;
  code: string;
  note: string;
  creator: string;
  placeTags: number[];
  styleTags: number[];
  pieces: BlueprintPiece[];
  pieceCount: number;
  image: { large: string; small: string } | null;
  likes: number;
  sharedOn: string;
}

export interface OwnBlueprint extends Blueprint {
  hidden: boolean;
}

export interface BlueprintFacets {
  places: Record<string, number>;
  styles: Record<string, number>;
  sizes: Record<BlueprintSize, number>;
}

export interface BlueprintPage {
  items: Blueprint[];
  total: number;
  page: number;
  pageSize: number;
  facets: BlueprintFacets;
}

export interface MyBlueprints {
  blueprints: OwnBlueprint[];
  liked: string[];
  max: number;
  uploads: boolean;
}

export interface BlueprintQuery {
  server: GameServer | "";
  place: number | null;
  style: number | null;
  piece: string;
  size: BlueprintSize | "";
  sort: BlueprintSort;
  page: number;
}

export const EMPTY_QUERY: BlueprintQuery = {
  server: "",
  place: null,
  style: null,
  piece: "",
  size: "",
  sort: "liked",
  page: 1,
};

export function isBlueprintId(value: string): boolean {
  return ID.test(value);
}

export function isPieceRef(value: string): boolean {
  return REF.test(value) && (PIECE_KINDS as readonly string[]).includes(value.split(".", 1)[0]);
}

function wholeNumber(value: string | null, most: number): number | null {
  if (!value || !WHOLE.test(value)) return null;
  const number = Number(value);
  return number <= most ? number : null;
}

export function parseBlueprintQuery(search: string | URLSearchParams): BlueprintQuery {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const server = params.get("server");
  const size = params.get("size");
  const sort = params.get("sort");
  const piece = params.get("piece") ?? "";
  return {
    server: isServer(server) ? server : "",
    place: wholeNumber(params.get("place"), 99_999),
    style: wholeNumber(params.get("style"), 99_999),
    piece: isPieceRef(piece) ? piece : "",
    size: (BLUEPRINT_SIZES as readonly (string | null)[]).includes(size) ? (size as BlueprintSize) : "",
    sort: sort === "new" ? "new" : "liked",
    page: wholeNumber(params.get("page"), PAGE_LAST) ?? 1,
  };
}

export function blueprintParams(query: BlueprintQuery): Record<string, string> {
  const params: Record<string, string> = {};
  if (query.server) params.server = query.server;
  if (query.place !== null) params.place = String(query.place);
  if (query.style !== null) params.style = String(query.style);
  if (query.piece) params.piece = query.piece;
  if (query.size) params.size = query.size;
  if (query.sort !== "liked") params.sort = query.sort;
  if (query.page > 1) params.page = String(query.page);
  return params;
}

export function blueprintSearch(query: BlueprintQuery): string {
  return new URLSearchParams(blueprintParams(query)).toString();
}

export function sameQuery(a: BlueprintQuery, b: BlueprintQuery): boolean {
  return blueprintSearch(a) === blueprintSearch(b);
}

export function pageCount(total: number, pageSize: number): number {
  if (pageSize <= 0) return 1;
  return Math.min(PAGE_LAST, Math.max(1, Math.ceil(total / pageSize)));
}

export function sizeOf(pieceCount: number): BlueprintSize {
  for (const size of BLUEPRINT_SIZES) {
    const [least, most] = SIZE_RANGES[size];
    if (pieceCount >= least && (most === null || pieceCount <= most)) return size;
  }
  return "large";
}

export function pieceKind(ref: string): string {
  return ref.split(".", 1)[0];
}

export function pieceGroup(ref: string): PieceGroup {
  const kind = pieceKind(ref);
  if (kind === "furniture") return "furniture";
  if (kind === "forage" || kind === "crop") return "plants";
  return "other";
}

export function groupPieces<T extends { ref: string }>(pieces: readonly T[]): { group: PieceGroup; pieces: T[] }[] {
  const grouped: Record<PieceGroup, T[]> = { furniture: [], plants: [], other: [] };
  for (const piece of pieces) grouped[pieceGroup(piece.ref)].push(piece);
  return PIECE_GROUPS.filter((group) => grouped[group].length > 0).map((group) => ({
    group,
    pieces: grouped[group],
  }));
}

export function previewPieces<T>(pieces: readonly T[], limit = PREVIEW_PIECES): { shown: T[]; more: number } {
  if (pieces.length <= limit) return { shown: [...pieces], more: 0 };
  const shown = pieces.slice(0, Math.max(0, limit - 1));
  return { shown, more: pieces.length - shown.length };
}

export function fitImage(width: number, height: number, maxWidth = IMAGE_MAX_WIDTH): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  if (width <= maxWidth) return { width: Math.round(width), height: Math.round(height) };
  return { width: maxWidth, height: Math.max(1, Math.round((height * maxWidth) / width)) };
}

export function fitsUpload(dataUrl: string): boolean {
  return dataUrl.startsWith("data:image/") && dataUrl.length <= IMAGE_CHARS_MAX;
}

export interface BlueprintDraft {
  server: string;
  title: string;
  code: string;
  creator: string;
  note: string;
  placeTags: number[];
  styleTags: number[];
  pieces: BlueprintPiece[];
}

export interface BlueprintFields {
  server: GameServer;
  title: string;
  code: string;
  note: string;
  creator: string;
  placeTags: number[];
  styleTags: number[];
  pieces: BlueprintPiece[];
}

export const EMPTY_BLUEPRINT: BlueprintDraft = {
  server: "",
  title: "",
  code: "",
  creator: "",
  note: "",
  placeTags: [],
  styleTags: [],
  pieces: [],
};

export type BlueprintError =
  | "server"
  | "title"
  | "titleLong"
  | "code"
  | "creatorLong"
  | "noteLong"
  | "places"
  | "placesMany"
  | "stylesMany"
  | "piecesMany"
  | "qty"
  | "characters"
  | "mention"
  | "link";

export type BlueprintCheck =
  | { ok: true; blueprint: BlueprintFields }
  | { ok: false; field: keyof BlueprintDraft; error: BlueprintError };

function plainText(
  value: string,
  limit: number,
  field: keyof BlueprintDraft,
  tooLong: BlueprintError,
): { text: string } | { ok: false; field: keyof BlueprintDraft; error: BlueprintError } {
  const text = tidyText(value);
  const error = textError(text, limit, "nameLong");
  if (!error) return { text };
  return { ok: false, field, error: error === "nameLong" ? tooLong : (error as BlueprintError) };
}

export function cleanBlueprintCode(value: string): string | null {
  const code = value.trim();
  return CODE.test(code) ? code : null;
}

export function checkBlueprint(draft: BlueprintDraft): BlueprintCheck {
  if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
  const title = tidyText(draft.title);
  if (!title) return { ok: false, field: "title", error: "title" };
  const titleText = plainText(draft.title, TITLE_MAX, "title", "titleLong");
  if (!("text" in titleText)) return titleText;
  const code = cleanBlueprintCode(draft.code);
  if (!code) return { ok: false, field: "code", error: "code" };
  const creator = plainText(draft.creator, CREATOR_MAX, "creator", "creatorLong");
  if (!("text" in creator)) return creator;
  const places = [...new Set(draft.placeTags)];
  if (places.length === 0) return { ok: false, field: "placeTags", error: "places" };
  if (places.length > PLACES_MAX) return { ok: false, field: "placeTags", error: "placesMany" };
  const styles = [...new Set(draft.styleTags)];
  if (styles.length > STYLES_MAX) return { ok: false, field: "styleTags", error: "stylesMany" };
  const counts = new Map<string, number>();
  for (const piece of draft.pieces) {
    if (!isPieceRef(piece.ref)) return { ok: false, field: "pieces", error: "qty" };
    if (!Number.isInteger(piece.qty) || piece.qty < 1 || piece.qty > QTY_MAX) {
      return { ok: false, field: "pieces", error: "qty" };
    }
    counts.set(piece.ref, Math.min(QTY_MAX, (counts.get(piece.ref) ?? 0) + piece.qty));
  }
  if (counts.size > PIECES_MAX) return { ok: false, field: "pieces", error: "piecesMany" };
  const note = plainText(draft.note, NOTE_MAX, "note", "noteLong");
  if (!("text" in note)) return note;
  return {
    ok: true,
    blueprint: {
      server: draft.server,
      title: titleText.text,
      code,
      note: note.text,
      creator: creator.text,
      placeTags: places,
      styleTags: styles,
      pieces: [...counts].map(([ref, qty]) => ({ ref, qty })),
    },
  };
}

export function draftOfBlueprint(blueprint: Blueprint): BlueprintDraft {
  return {
    server: blueprint.server,
    title: blueprint.title,
    code: blueprint.code,
    creator: blueprint.creator,
    note: blueprint.note,
    placeTags: [...blueprint.placeTags],
    styleTags: [...blueprint.styleTags],
    pieces: blueprint.pieces.map((piece) => ({ ...piece })),
  };
}

export function toggleTag(chosen: readonly number[], id: number, most: number): number[] {
  if (chosen.includes(id)) return chosen.filter((each) => each !== id);
  if (chosen.length >= most) return [...chosen.slice(1), id];
  return [...chosen, id];
}

export function addPiece(pieces: readonly BlueprintPiece[], ref: string): BlueprintPiece[] {
  if (pieces.some((piece) => piece.ref === ref)) {
    return pieces.map((piece) =>
      piece.ref === ref ? { ...piece, qty: Math.min(QTY_MAX, piece.qty + 1) } : piece,
    );
  }
  return [...pieces, { ref, qty: 1 }];
}

export function setQty(pieces: readonly BlueprintPiece[], ref: string, qty: number): BlueprintPiece[] {
  const clamped = Math.min(QTY_MAX, Math.max(1, Math.round(Number.isFinite(qty) ? qty : 1)));
  return pieces.map((piece) => (piece.ref === ref ? { ...piece, qty: clamped } : piece));
}

export function removePiece(pieces: readonly BlueprintPiece[], ref: string): BlueprintPiece[] {
  return pieces.filter((piece) => piece.ref !== ref);
}

export interface TagOption {
  id: number;
  name: string;
}

export interface TagGroup {
  id: number;
  name: string;
  tags: TagOption[];
}

export interface BlueprintTags {
  places: TagGroup[];
  styles: TagGroup[];
}

export const NO_TAGS: BlueprintTags = { places: [], styles: [] };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function wholeId(value: unknown): number | null {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= 0 ? number : null;
}

export function readBlueprintTags(table: unknown, locale: Locale): BlueprintTags {
  const data = record(table);
  if (!data) return NO_TAGS;
  const groupNames = new Map<number, string>();
  for (const entry of Array.isArray(data.groups) ? data.groups : []) {
    const group = record(entry);
    const id = wholeId(group?.id);
    if (group && id !== null) groupNames.set(id, localize(record(group.name) as Localized, locale));
  }
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const read = (sectionId: string): TagGroup[] => {
    const section = sections.map(record).find((each) => each?.id === sectionId);
    const groups = new Map<number, TagGroup>();
    for (const entry of Array.isArray(section?.rows) ? section.rows : []) {
      const row = record(entry);
      const id = wholeId(row?.id);
      const groupId = wholeId(row?.group) ?? 0;
      const name = localize(record(row?.name) as Localized, locale);
      if (id === null || !name) continue;
      const group = groups.get(groupId) ?? { id: groupId, name: groupNames.get(groupId) ?? "", tags: [] };
      group.tags.push({ id, name });
      groups.set(groupId, group);
    }
    return [...groups.values()];
  };
  return { places: read("places"), styles: read("styles") };
}

export function tagNames(groups: readonly TagGroup[]): Map<number, string> {
  return new Map(groups.flatMap((group) => group.tags.map((tag) => [tag.id, tag.name] as const)));
}
