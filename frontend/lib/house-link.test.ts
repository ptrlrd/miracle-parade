import { describe, expect, it, vi } from "vitest";
import {
  catalogOf,
  clampInto,
  decodePackedPlan,
  decodePlan,
  encodePlan,
  HOUSE_LINK_VERSION,
  HOUSE_PARAM,
  MAX_ITEMS_PER_ROOM,
  packPlan,
  PLAN_PARAM,
  planFromSearch,
  unpackPlan,
  writePlanParams,
  type PlannerPiece,
  type Room,
  type Turn,
} from "./house-plan";
import { fromBase64Url, sealLink } from "./packed-link";

vi.setConfig({ testTimeout: 120_000 });

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ID_POOL = ["1101", "1128", "1132", "20011", "20012", "60543", "140027", "145007", "0", "7", "0123", "chair", "Lamp2", "lamp2", "123456789012345", "1234567890123456"];
const FLOORS = ["30001", "30002", "tile"];
const WALLS = ["31001", "31002", "brick"];

function randomRooms(next: () => number, maxItems = 30): Room[] {
  const count = 1 + Math.floor(next() * 4);
  return Array.from({ length: count }, () => {
    const w = 4 + Math.floor(next() * 13);
    const h = 4 + Math.floor(next() * 13);
    const room: Room = { w, h, items: [] };
    if (next() < 0.5) room.floor = FLOORS[Math.floor(next() * FLOORS.length)];
    if (next() < 0.5) room.wall = WALLS[Math.floor(next() * WALLS.length)];
    const items = Math.floor(next() * maxItems);
    for (let at = 0; at < items; at += 1) {
      room.items.push({
        id: ID_POOL[Math.floor(next() * ID_POOL.length)],
        x: Math.floor(next() * w),
        y: Math.floor(next() * h),
        turn: Math.floor(next() * 4) as Turn,
      });
    }
    return room;
  });
}

function key(rooms: readonly Room[]): string {
  return JSON.stringify(rooms.map((room) => [room.w, room.h, room.floor ?? null, room.wall ?? null, room.items]));
}

describe("packed house links", () => {
  it("round-trips random houses exactly, keeping item order", () => {
    const next = random(21);
    for (let round = 0; round < 3000; round += 1) {
      const rooms = randomRooms(next);
      const text = packPlan(rooms);
      expect(text).not.toBeNull();
      expect(unpackPlan(text)).toEqual(rooms);
    }
    const full = randomRooms(random(22), 0).map((room) => ({
      ...room,
      items: Array.from({ length: MAX_ITEMS_PER_ROOM }, (_, at) => ({
        id: ID_POOL[at % ID_POOL.length],
        x: at % room.w,
        y: Math.floor(at / room.w) % room.h,
        turn: (at % 4) as Turn,
      })),
    }));
    expect(unpackPlan(packPlan(full))).toEqual(full);
  });

  it("gives every distinct house its own link and the same house the same link", () => {
    const next = random(23);
    const byHouse = new Map<string, string>();
    const byLink = new Map<string, string>();
    for (let round = 0; round < 10000; round += 1) {
      const rooms = randomRooms(next, 4);
      const text = packPlan(rooms)!;
      const id = key(rooms);
      expect(byHouse.get(id) ?? text).toBe(text);
      expect(byLink.get(text) ?? id).toBe(id);
      byHouse.set(id, text);
      byLink.set(text, id);
      expect(packPlan(structuredClone(rooms))).toBe(text);
    }
  });

  it("tells apart houses that differ only in item order", () => {
    const a: Room = { w: 6, h: 6, items: [{ id: "1101", x: 0, y: 0, turn: 0 }, { id: "1128", x: 1, y: 1, turn: 0 }] };
    const b: Room = { ...a, items: [...a.items].reverse() };
    expect(packPlan([a])).not.toBe(packPlan([b]));
  });

  it("refuses houses it cannot hold exactly", () => {
    const room: Room = { w: 6, h: 6, items: [] };
    expect(packPlan([])).toBeNull();
    expect(packPlan([room, room, room, room, room])).toBeNull();
    expect(packPlan([{ ...room, w: 17 }])).toBeNull();
    expect(packPlan([{ ...room, items: [{ id: "1101", x: 6, y: 0, turn: 0 }] }])).toBeNull();
    expect(packPlan([{ ...room, items: [{ id: "a.b", x: 0, y: 0, turn: 0 }] }])).toBeNull();
    expect(packPlan([{ ...room, floor: "" }])).toBeNull();
  });

  it("rejects every one-character typo, every truncation and any extra character", () => {
    const next = random(24);
    for (let round = 0; round < 25; round += 1) {
      const text = packPlan(randomRooms(next, 6))!;
      for (let at = 0; at < text.length; at += 1) {
        for (const char of ALPHABET) {
          if (char === text[at]) continue;
          expect(unpackPlan(text.slice(0, at) + char + text.slice(at + 1))).toBeNull();
        }
      }
      for (let cut = 0; cut < text.length; cut += 1) expect(unpackPlan(text.slice(0, cut))).toBeNull();
      for (const char of ALPHABET) expect(unpackPlan(text + char)).toBeNull();
    }
  });

  it("rejects well-sealed links with a wrong version, bad values or a second spelling", () => {
    const seal = (bytes: number[], version = HOUSE_LINK_VERSION) =>
      sealLink(version, (writer) => bytes.forEach((byte) => writer.byte(byte)));
    expect(unpackPlan(seal([1, 7, 0, 1, 0x22, 4, 0, 0]))).toEqual([{ w: 6, h: 6, items: [{ id: "7", x: 0, y: 0, turn: 0 }] }]);
    expect(unpackPlan(seal([1, 7, 0, 1, 0x22, 4, 0, 0], 2))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 1, 0x22, 4, 0, 0, 0]))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 1, 0x22, 4, 0, 36]))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 1, 0xd2, 4, 0, 0]))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 1, 0x22, 4, 4, 0]))).toBeNull();
    expect(unpackPlan(seal([2, 7, 0, 0, 1, 0x22, 4, 0, 0]))).toBeNull();
    expect(unpackPlan(seal([0, 1, 2, 0x31, 0x32, 1, 0x22, 4, 0, 0]))).toBeNull();
    expect(unpackPlan(seal([0, 2, 1, 0x62, 1, 0x61, 1, 0x22, 8, 0, 0, 4, 1]))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 0]))).toBeNull();
    expect(unpackPlan(seal([1, 7, 0, 5]))).toBeNull();
    expect(unpackPlan(seal([1, 0x87, 0x00, 0, 1, 0x22, 4, 0, 0]))).toBeNull();
  });

  it("decodes only canonical links among many short sealed payloads", () => {
    const check = (payload: number[]) => {
      const text = sealLink(HOUSE_LINK_VERSION, (writer) => payload.forEach((byte) => writer.byte(byte)));
      const rooms = unpackPlan(text);
      if (rooms) expect(packPlan(rooms)).toBe(text);
      return rooms ? 1 : 0;
    };
    let accepted = 0;
    for (let a = 0; a < 256; a += 1) for (let b = 0; b < 256; b += 1) accepted += check([0, 0, 1, a, b]);
    const next = random(25);
    for (let round = 0; round < 30000; round += 1) {
      const sealed = fromBase64Url(packPlan(randomRooms(next, 6))!)!;
      const payload = [...sealed.subarray(1, sealed.length - 2)];
      const at = Math.floor(next() * (payload.length + 1));
      const change = Math.floor(next() * 3);
      const byte = next() < 0.5 ? Math.floor(next() * 256) : Math.floor(next() * 16);
      if (change === 0) payload.splice(at, 1);
      else if (change === 1) payload.splice(at, 0, byte);
      else payload[Math.min(at, payload.length - 1)] = byte;
      accepted += check(payload);
    }
    expect(accepted).toBeGreaterThan(100);
  }, 120_000);
});

const BED: PlannerPiece = { id: "10", name: "Bed", slug: "bed", category: "basic", w: 2, h: 3 };
const STOOL: PlannerPiece = { id: "11", name: "Stool", slug: "stool", category: "basic", w: 1, h: 1 };
const FLOOR: PlannerPiece = { id: "20", name: "Tiles", slug: "tiles", category: "basic", w: 1, h: 1, surface: "floor" };
const WALL: PlannerPiece = { id: "21", name: "Paper", slug: "paper", category: "basic", w: 1, h: 1, surface: "wall" };
const catalog = catalogOf([BED, STOOL, FLOOR, WALL]);

describe("opening a packed house in the planner", () => {
  const rooms: Room[] = [
    { w: 6, h: 6, floor: "20", wall: "21", items: [{ id: "10", x: 4, y: 3, turn: 0 }, { id: "11", x: 5, y: 5, turn: 2 }] },
    { w: 8, h: 4, items: [{ id: "10", x: 0, y: 0, turn: 1 }] },
  ];

  it("opens exactly what was shared", () => {
    expect(decodePackedPlan(packPlan(rooms), catalog)).toEqual(rooms);
    expect(planFromSearch(`?${HOUSE_PARAM}=${packPlan(rooms)}&${PLAN_PARAM}=6x6`, catalog)).toEqual(rooms);
  });

  it("shows nothing rather than a nearby house", () => {
    const misfit = (room: Room) => decodePackedPlan(packPlan([room]), catalog);
    expect(misfit({ w: 6, h: 6, items: [{ id: "99", x: 0, y: 0, turn: 0 }] })).toBeNull();
    expect(misfit({ w: 6, h: 6, items: [{ id: "20", x: 0, y: 0, turn: 0 }] })).toBeNull();
    expect(misfit({ w: 6, h: 6, items: [{ id: "10", x: 5, y: 0, turn: 0 }] })).toBeNull();
    expect(misfit({ w: 6, h: 6, floor: "21", items: [] })).toBeNull();
    expect(misfit({ w: 6, h: 6, wall: "10", items: [] })).toBeNull();
    expect(planFromSearch(`?${HOUSE_PARAM}=broken&${PLAN_PARAM}=6x6`, catalog)).toBeNull();
    const fits = { w: 6, h: 6, items: [{ id: "10", x: 4, y: 3, turn: 0 as Turn }] };
    expect(clampInto(fits, fits.items[0], BED)).toEqual(fits.items[0]);
  });

  it("still opens old plan links exactly as before", () => {
    const old = "6x6-f20-w21-10.4.3-11.5.5.2_8x4-10.0.0.1";
    expect(encodePlan(rooms)).toBe(old);
    expect(planFromSearch(`?${PLAN_PARAM}=${old}`, catalog)).toEqual(decodePlan(old, catalog));
    expect(planFromSearch(`?${PLAN_PARAM}=${old}`, catalog)).toEqual(rooms);
  });

  it("writes the packed parameter and drops the old one", () => {
    const params = new URLSearchParams(`${PLAN_PARAM}=6x6&keep=1`);
    writePlanParams(params, rooms);
    expect(params.has(PLAN_PARAM)).toBe(false);
    expect(params.get("keep")).toBe("1");
    expect(planFromSearch(`?${params}`, catalog)).toEqual(rooms);
  });
});
