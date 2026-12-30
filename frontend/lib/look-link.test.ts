import { describe, expect, it, vi } from "vitest";
import {
  decodeStudioParams,
  LOOK_COLORS,
  LOOK_LINK_VERSION,
  LOOK_PARAM,
  packLook,
  unpackLook,
  type LookColors,
  type PackedLook,
} from "./character";
import { fromBase64Url, openLink, sealLink, toBase64Url } from "./packed-link";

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

const COLOR_POOL = ["0", "1", "2", "6", "12", "007", "123456789012345", "1234567890123456", "dark", "dark-blue", "x_y", "z".repeat(24)];
const POSE_POOL = [null, "wave", "dance-1", "sit", "a", "0", "x".repeat(24)];
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function randomLook(next: () => number): PackedLook {
  const count = Math.floor(next() * 12);
  const ids: number[] = [];
  for (let at = 0; at < count; at += 1) {
    const scale = next();
    ids.push(scale < 0.6 ? 60000 + Math.floor(next() * 3000) : scale < 0.9 ? 1 + Math.floor(next() * 200) : 1 + Math.floor(next() * 999_999_999_999));
  }
  const colors: LookColors = {};
  for (const key of LOOK_COLORS) if (next() < 0.5) colors[key] = COLOR_POOL[Math.floor(next() * COLOR_POOL.length)];
  return { ids, colors, pose: POSE_POOL[Math.floor(next() * POSE_POOL.length)], full: next() < 0.5 };
}

function canonical(look: PackedLook): PackedLook {
  return { ...look, ids: [...new Set(look.ids)].sort((a, b) => a - b) };
}

function key(look: PackedLook): string {
  const sorted = canonical(look);
  return JSON.stringify([sorted.ids, LOOK_COLORS.map((name) => sorted.colors[name] ?? null), sorted.pose, sorted.full]);
}

describe("packed outfit links", () => {
  it("round-trips random looks exactly", () => {
    const next = random(11);
    for (let round = 0; round < 5000; round += 1) {
      const look = randomLook(next);
      const text = packLook(look);
      expect(text).not.toBeNull();
      expect(unpackLook(text)).toEqual(canonical(look));
    }
  });

  it("gives every distinct look its own link and the same look the same link", () => {
    const next = random(12);
    const byLook = new Map<string, string>();
    const byLink = new Map<string, string>();
    for (let round = 0; round < 20000; round += 1) {
      const look = randomLook(next);
      const text = packLook(look)!;
      const id = key(look);
      expect(byLook.get(id) ?? text).toBe(text);
      expect(byLink.get(text) ?? id).toBe(id);
      byLook.set(id, text);
      byLink.set(text, id);
    }
    expect(byLook.size).toBeGreaterThan(15000);
  });

  it("ignores piece order and repeats", () => {
    const next = random(13);
    for (let round = 0; round < 1000; round += 1) {
      const look = randomLook(next);
      const shuffled = [...look.ids, ...look.ids.slice(0, 2)].sort(() => next() - 0.5);
      expect(packLook({ ...look, ids: shuffled })).toBe(packLook(look));
    }
  });

  it("refuses looks it cannot hold exactly", () => {
    expect(packLook({ ids: [0], colors: {}, pose: null, full: false })).toBeNull();
    expect(packLook({ ids: [1.5], colors: {}, pose: null, full: false })).toBeNull();
    expect(packLook({ ids: [10 ** 12], colors: {}, pose: null, full: false })).toBeNull();
    expect(packLook({ ids: Array.from({ length: 33 }, (_, at) => at + 1), colors: {}, pose: null, full: false })).toBeNull();
    expect(packLook({ ids: [], colors: { skin: "a b" }, pose: null, full: false })).toBeNull();
  });

  it("rejects every one-character typo, every truncation and any extra character", () => {
    const next = random(14);
    for (let round = 0; round < 60; round += 1) {
      const text = packLook(randomLook(next))!;
      for (let at = 0; at < text.length; at += 1) {
        for (const char of ALPHABET) {
          if (char === text[at]) continue;
          expect(unpackLook(text.slice(0, at) + char + text.slice(at + 1))).toBeNull();
        }
      }
      for (let cut = 0; cut < text.length; cut += 1) expect(unpackLook(text.slice(0, cut))).toBeNull();
      for (const char of ALPHABET) expect(unpackLook(text + char)).toBeNull();
    }
  }, 120_000);

  it("rejects well-sealed links with a wrong version, bad values or a second spelling", () => {
    const seal = (bytes: number[], version = LOOK_LINK_VERSION) =>
      sealLink(version, (writer) => bytes.forEach((byte) => writer.byte(byte)));
    expect(unpackLook(seal([0, 1, 59]))).toEqual({ ids: [60], colors: {}, pose: null, full: false });
    expect(unpackLook(seal([0, 1, 59], 2))).toBeNull();
    expect(unpackLook(seal([32, 0]))).toBeNull();
    expect(unpackLook(seal([0, 33]))).toBeNull();
    expect(unpackLook(seal([0, 1, 0xbb, 0x00]))).toBeNull();
    expect(unpackLook(seal([0, 1, 59, 0]))).toBeNull();
    expect(unpackLook(seal([2, 0, 3, 0x31, 0x32]))).toBeNull();
    expect(unpackLook(seal([2, 0, 3, 0x61, 0x20]))).toBeNull();
    expect(unpackLook(seal([16, 0, 1, 0x41]))).toBeNull();
    expect(unpackLook(seal([16, 0, 0]))).toBeNull();
    expect(unpackLook(seal([0, 1, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]))).toBeNull();
  });

  it("decodes only canonical links among every short sealed payload", () => {
    const check = (payload: number[]) => {
      const text = sealLink(LOOK_LINK_VERSION, (writer) => payload.forEach((byte) => writer.byte(byte)));
      const look = unpackLook(text);
      if (look) expect(packLook(look)).toBe(text);
      return look ? 1 : 0;
    };
    let accepted = check([]);
    for (let a = 0; a < 256; a += 1) {
      accepted += check([a]);
      for (let b = 0; b < 256; b += 1) accepted += check([a, b]);
    }
    const next = random(15);
    for (let round = 0; round < 100000; round += 1) {
      const sealed = fromBase64Url(packLook(randomLook(next))!)!;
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

  it("reads the packed parameter ahead of old ones and shows nothing for a broken one", () => {
    const text = packLook({ ids: [60, 11], colors: { skin: "2" }, pose: "wave", full: true })!;
    expect(decodeStudioParams(`?${LOOK_PARAM}=${text}&wear=70`)).toEqual({
      ids: [11, 60],
      colors: { skin: "2" },
      pose: "wave",
      full: true,
      present: true,
    });
    const empty = { ids: [], colors: {}, pose: null, full: false, present: false };
    expect(decodeStudioParams(`?${LOOK_PARAM}=${text.slice(1)}&wear=70`)).toEqual(empty);
    expect(decodeStudioParams(`?${LOOK_PARAM}=&wear=70`)).toEqual(empty);
    expect(openLink(toBase64Url(Uint8Array.of(LOOK_LINK_VERSION)), LOOK_LINK_VERSION, () => 1)).toBeNull();
  });
});
