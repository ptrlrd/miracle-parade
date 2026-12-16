import { isDecimalToken, MalformedLink, openLink, sealLink, type ByteReader, type ByteWriter } from "./packed-link";

export type Surface = "floor" | "wall";
export type Turn = 0 | 1 | 2 | 3;

export interface PlannerPiece {
  id: string;
  name: string;
  slug: string;
  category: string;
  w: number;
  h: number;
  icon?: string;
  price?: number;
  model?: boolean;
  surface?: Surface;
  set?: string;
  colors?: string[];
  materials?: string[];
  rarity?: number;
}

export interface Placed {
  id: string;
  x: number;
  y: number;
  turn: Turn;
}

export interface Room {
  w: number;
  h: number;
  items: Placed[];
  floor?: string;
  wall?: string;
}

export interface HousePreset {
  level: number;
  rooms: readonly (readonly [w: number, h: number])[];
  measured: boolean;
}

export const HOUSES: readonly HousePreset[] = [
  { level: 1, rooms: [[6, 6]], measured: true },
  { level: 2, rooms: [[8, 8]], measured: true },
  { level: 3, rooms: [[10, 10]], measured: true },
  { level: 4, rooms: [[10, 10], [10, 10]], measured: false },
  { level: 5, rooms: [[10, 10], [10, 10], [10, 10]], measured: false },
];

export const MIN_SIDE = 4;
export const MAX_SIDE = 16;
export const MAX_ROOMS = 4;
export const MAX_ITEMS_PER_ROOM = 120;
export const PLAN_PARAM = "plan";
export const HOUSE_PARAM = "h";
export const HOUSE_LINK_VERSION = 1;
const PIECE_ID = /^[A-Za-z0-9]{1,64}$/;
const MAX_PIECE_ID_LENGTH = 64;
const MAX_DISTINCT = MAX_ROOMS * (MAX_ITEMS_PER_ROOM + 2);

export type Catalog = ReadonlyMap<string, PlannerPiece>;

export function catalogOf(pieces: readonly PlannerPiece[]): Catalog {
  return new Map(pieces.map((piece) => [piece.id, piece]));
}

function side(value: number): number {
  return Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(value) || MIN_SIDE));
}

export function emptyRoom(w: number, h: number): Room {
  return { w: side(w), h: side(h), items: [] };
}

export function roomsFor(level: number): Room[] {
  const preset = HOUSES.find((house) => house.level === level) ?? HOUSES[0];
  return preset.rooms.map(([w, h]) => emptyRoom(w, h));
}

export function nextTurn(turn: Turn): Turn {
  return ((turn + 1) % 4) as Turn;
}

export function footprint(piece: PlannerPiece, turn: Turn): { w: number; h: number } {
  return turn % 2 === 1 ? { w: piece.h, h: piece.w } : { w: piece.w, h: piece.h };
}

export function clampInto(room: Room, item: Placed, piece: PlannerPiece): Placed {
  const size = footprint(piece, item.turn);
  return {
    ...item,
    x: Math.min(Math.max(0, item.x), Math.max(0, room.w - size.w)),
    y: Math.min(Math.max(0, item.y), Math.max(0, room.h - size.h)),
  };
}

function cellsOf(room: Room, catalog: Catalog): Uint16Array {
  const cells = new Uint16Array(room.w * room.h);
  for (const item of room.items) {
    const piece = catalog.get(item.id);
    if (!piece) continue;
    const size = footprint(piece, item.turn);
    for (let y = item.y; y < Math.min(room.h, item.y + size.h); y += 1) {
      for (let x = item.x; x < Math.min(room.w, item.x + size.w); x += 1) {
        cells[y * room.w + x] += 1;
      }
    }
  }
  return cells;
}

export function overlapping(room: Room, catalog: Catalog): Set<number> {
  const cells = cellsOf(room, catalog);
  const hits = new Set<number>();
  room.items.forEach((item, index) => {
    const piece = catalog.get(item.id);
    if (!piece) return;
    const size = footprint(piece, item.turn);
    for (let y = item.y; y < Math.min(room.h, item.y + size.h); y += 1) {
      for (let x = item.x; x < Math.min(room.w, item.x + size.w); x += 1) {
        if (cells[y * room.w + x] > 1) hits.add(index);
      }
    }
  });
  return hits;
}

export function freeSpot(room: Room, catalog: Catalog, piece: PlannerPiece): Placed {
  const cells = cellsOf(room, catalog);
  for (const turn of [0, 1] as const) {
    const size = footprint(piece, turn);
    for (let y = 0; y + size.h <= room.h; y += 1) {
      for (let x = 0; x + size.w <= room.w; x += 1) {
        let clear = true;
        for (let dy = 0; clear && dy < size.h; dy += 1) {
          for (let dx = 0; dx < size.w; dx += 1) {
            if (cells[(y + dy) * room.w + x + dx] > 0) {
              clear = false;
              break;
            }
          }
        }
        if (clear) return { id: piece.id, x, y, turn };
      }
    }
  }
  return clampInto(room, { id: piece.id, x: 0, y: 0, turn: 0 }, piece);
}

export function resize(room: Room, w: number, h: number, catalog: Catalog): Room {
  const next = { ...room, w: side(w), h: side(h) };
  return {
    ...next,
    items: room.items.map((item) => {
      const piece = catalog.get(item.id);
      return piece ? clampInto(next, item, piece) : item;
    }),
  };
}

export function encodePlan(rooms: readonly Room[]): string {
  return rooms
    .map((room) =>
      [
        `${room.w}x${room.h}`,
        ...(room.floor ? [`f${room.floor}`] : []),
        ...(room.wall ? [`w${room.wall}`] : []),
        ...room.items.map((item) => `${item.id}.${item.x}.${item.y}${item.turn ? `.${item.turn}` : ""}`),
      ].join("-"),
    )
    .join("_");
}

export function decodePlan(text: string | null | undefined, catalog: Catalog): Room[] | null {
  if (!text) return null;
  const rooms: Room[] = [];
  for (const part of text.split("_").slice(0, MAX_ROOMS)) {
    const [size, ...entries] = part.split("-");
    const match = /^(\d{1,2})x(\d{1,2})$/.exec(size);
    if (!match) return null;
    const room = emptyRoom(Number(match[1]), Number(match[2]));
    for (const entry of entries) {
      const covering = /^([fw])([A-Za-z0-9]+)$/.exec(entry);
      if (covering) {
        const wanted: Surface = covering[1] === "f" ? "floor" : "wall";
        if (catalog.get(covering[2])?.surface === wanted) room[wanted] = covering[2];
        continue;
      }
      const found = /^([A-Za-z0-9]+)\.(\d{1,2})\.(\d{1,2})(?:\.([123]))?$/.exec(entry);
      const piece = found ? catalog.get(found[1]) : undefined;
      if (!found || !piece || piece.surface || room.items.length >= MAX_ITEMS_PER_ROOM) continue;
      room.items.push(
        clampInto(
          room,
          { id: piece.id, x: Number(found[2]), y: Number(found[3]), turn: Number(found[4] ?? 0) as Turn },
          piece,
        ),
      );
    }
    rooms.push(room);
  }
  return rooms.length > 0 ? rooms : null;
}

function representable(rooms: readonly Room[]): boolean {
  if (rooms.length < 1 || rooms.length > MAX_ROOMS) return false;
  return rooms.every(
    (room) =>
      Number.isInteger(room.w) &&
      Number.isInteger(room.h) &&
      room.w >= MIN_SIDE &&
      room.w <= MAX_SIDE &&
      room.h >= MIN_SIDE &&
      room.h <= MAX_SIDE &&
      (room.floor === undefined || PIECE_ID.test(room.floor)) &&
      (room.wall === undefined || PIECE_ID.test(room.wall)) &&
      room.items.length <= MAX_ITEMS_PER_ROOM &&
      room.items.every(
        (item) =>
          PIECE_ID.test(item.id) &&
          Number.isInteger(item.x) &&
          Number.isInteger(item.y) &&
          item.x >= 0 &&
          item.y >= 0 &&
          item.x < room.w &&
          item.y < room.h &&
          [0, 1, 2, 3].includes(item.turn),
      ),
  );
}

function usedIds(rooms: readonly Room[]): { numbers: number[]; names: string[] } {
  const all = new Set<string>();
  for (const room of rooms) {
    if (room.floor !== undefined) all.add(room.floor);
    if (room.wall !== undefined) all.add(room.wall);
    for (const item of room.items) all.add(item.id);
  }
  const numbers = [...all].filter(isDecimalToken).map(Number).sort((a, b) => a - b);
  const names = [...all].filter((id) => !isDecimalToken(id)).sort((a, b) => (a < b ? -1 : 1));
  return { numbers, names };
}

function writePlan(writer: ByteWriter, rooms: readonly Room[]): void {
  const { numbers, names } = usedIds(rooms);
  const index = new Map<string, number>();
  writer.varint(numbers.length);
  numbers.forEach((id, at) => {
    writer.varint(at === 0 ? id : id - numbers[at - 1] - 1);
    index.set(String(id), at);
  });
  writer.varint(names.length);
  names.forEach((id, at) => {
    writer.varint(id.length).ascii(id);
    index.set(id, numbers.length + at);
  });
  writer.varint(rooms.length);
  for (const room of rooms) {
    writer.byte((room.w - MIN_SIDE) * 16 + (room.h - MIN_SIDE));
    writer.varint(room.items.length * 4 + (room.floor !== undefined ? 2 : 0) + (room.wall !== undefined ? 1 : 0));
    if (room.floor !== undefined) writer.varint(index.get(room.floor)!);
    if (room.wall !== undefined) writer.varint(index.get(room.wall)!);
    for (const item of room.items) {
      writer.varint(index.get(item.id)! * 4 + item.turn);
      writer.byte(item.y * room.w + item.x);
    }
  }
}

function readPlan(reader: ByteReader): Room[] {
  const ids: string[] = [];
  const numberCount = reader.bounded(MAX_DISTINCT);
  let previous = -1;
  for (let at = 0; at < numberCount; at += 1) {
    const id = previous + reader.varint() + 1;
    const text = String(id);
    if (!isDecimalToken(text)) throw new MalformedLink("piece number");
    ids.push(text);
    previous = id;
  }
  const nameCount = reader.bounded(MAX_DISTINCT - numberCount);
  let last = "";
  for (let at = 0; at < nameCount; at += 1) {
    const id = reader.ascii(reader.bounded(MAX_PIECE_ID_LENGTH, 1));
    if (!PIECE_ID.test(id) || isDecimalToken(id) || (at > 0 && id <= last)) throw new MalformedLink("piece name");
    ids.push(id);
    last = id;
  }
  const used = new Set<number>();
  const pick = (at: number) => {
    if (at >= ids.length) throw new MalformedLink("piece index");
    used.add(at);
    return ids[at];
  };
  const rooms: Room[] = [];
  const roomCount = reader.bounded(MAX_ROOMS, 1);
  for (let at = 0; at < roomCount; at += 1) {
    const size = reader.byte();
    const w = (size >> 4) + MIN_SIDE;
    const h = (size & 15) + MIN_SIDE;
    if (w > MAX_SIDE || h > MAX_SIDE) throw new MalformedLink("room size");
    const header = reader.bounded(MAX_ITEMS_PER_ROOM * 4 + 3);
    const room: Room = { w, h, items: [] };
    if (header & 2) room.floor = pick(reader.varint());
    if (header & 1) room.wall = pick(reader.varint());
    for (let count = 0; count < header >> 2; count += 1) {
      const tag = reader.varint();
      const id = pick(Math.floor(tag / 4));
      const cell = reader.byte();
      if (cell >= w * h) throw new MalformedLink("cell");
      room.items.push({ id, x: cell % w, y: Math.floor(cell / w), turn: (tag % 4) as Turn });
    }
    rooms.push(room);
  }
  if (used.size !== ids.length) throw new MalformedLink("unused piece");
  return rooms;
}

export function packPlan(rooms: readonly Room[]): string | null {
  if (!representable(rooms)) return null;
  return sealLink(HOUSE_LINK_VERSION, (writer) => writePlan(writer, rooms));
}

export function unpackPlan(text: string | null | undefined): Room[] | null {
  return openLink(text, HOUSE_LINK_VERSION, readPlan);
}

function fitsCatalog(rooms: readonly Room[], catalog: Catalog): boolean {
  return rooms.every(
    (room) =>
      (room.floor === undefined || catalog.get(room.floor)?.surface === "floor") &&
      (room.wall === undefined || catalog.get(room.wall)?.surface === "wall") &&
      room.items.every((item) => {
        const piece = catalog.get(item.id);
        if (!piece || piece.surface) return false;
        const placed = clampInto(room, item, piece);
        return placed.x === item.x && placed.y === item.y;
      }),
  );
}

export function decodePackedPlan(text: string | null | undefined, catalog: Catalog): Room[] | null {
  const rooms = unpackPlan(text);
  return rooms && fitsCatalog(rooms, catalog) ? rooms : null;
}

export function planFromSearch(search: string, catalog: Catalog): Room[] | null {
  const params = new URLSearchParams(search);
  if (params.has(HOUSE_PARAM)) return decodePackedPlan(params.get(HOUSE_PARAM), catalog);
  return decodePlan(params.get(PLAN_PARAM), catalog);
}

export function writePlanParams(params: URLSearchParams, rooms: readonly Room[]): void {
  const packed = packPlan(rooms);
  params.delete(packed === null ? HOUSE_PARAM : PLAN_PARAM);
  if (packed === null) params.set(PLAN_PARAM, encodePlan(rooms));
  else params.set(HOUSE_PARAM, packed);
}

export function levelOf(rooms: readonly Room[]): number | null {
  const match = HOUSES.find(
    (house) =>
      house.rooms.length === rooms.length &&
      (!house.measured || house.rooms.every(([w, h], index) => rooms[index].w === w && rooms[index].h === h)),
  );
  return match?.level ?? null;
}

function placedPieces(rooms: readonly Room[], catalog: Catalog): PlannerPiece[] {
  return rooms.flatMap((room) =>
    room.items.flatMap((item) => {
      const piece = catalog.get(item.id);
      return piece ? [piece] : [];
    }),
  );
}

export function shopTotal(rooms: readonly Room[], catalog: Catalog): { total: number; unpriced: number } {
  let total = 0;
  let unpriced = 0;
  for (const piece of placedPieces(rooms, catalog)) {
    if (piece.price === undefined) unpriced += 1;
    else total += piece.price;
  }
  return { total, unpriced };
}

function tally(values: Iterable<string>): number {
  const counts = new Map<string, number>();
  let most = 0;
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > most) most = count;
  }
  return most;
}

function tier(value: number, steps: readonly (readonly [atLeast: number, points: number])[]): number {
  let points = 0;
  for (const [atLeast, worth] of steps) if (value >= atLeast) points = worth;
  return points;
}

const MATCHING = [[4, 30], [8, 60], [15, 120]] as const;

export function estimateRating(rooms: readonly Room[], catalog: Catalog): number {
  const pieces = placedPieces(rooms, catalog);
  const sets = pieces.flatMap((piece) => (piece.set ? [piece.set] : []));
  const rarity = pieces.reduce((sum, piece) => sum + (piece.rarity ?? 1), 0);
  const decorations = pieces.filter((piece) => piece.category === "decor").length;
  return Math.max(
    0,
    Math.min(300, pieces.length * 2) +
      -tier(tally(pieces.map((piece) => piece.id)), [[5, 20], [8, 40]]) +
      tier(new Set(sets).size, [[3, 20], [5, 40], [7, 85]]) +
      tier(tally(pieces.flatMap((piece) => piece.colors ?? [])), MATCHING) +
      tier(tally(pieces.flatMap((piece) => piece.materials ?? [])), MATCHING) +
      tier(rarity, [[10, 30], [25, 70]]) +
      tier(decorations, [[4, 15], [8, 30]]) +
      tier(tally(sets), [[3, 20], [6, 50], [9, 80]]),
  );
}
