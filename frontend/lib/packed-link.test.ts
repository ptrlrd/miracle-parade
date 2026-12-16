import { describe, expect, it } from "vitest";
import { ByteReader, ByteWriter, crc16, fromBase64Url, openLink, sealLink, toBase64Url } from "./packed-link";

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

describe("base64url", () => {
  it("matches the platform encoder on random bytes", () => {
    const next = random(1);
    for (let round = 0; round < 2000; round += 1) {
      const bytes = Uint8Array.from({ length: Math.floor(next() * 70) }, () => Math.floor(next() * 256));
      const text = toBase64Url(bytes);
      expect(text).toBe(Buffer.from(bytes).toString("base64url"));
      expect(fromBase64Url(text)).toEqual(bytes);
    }
  });

  it("accepts only the one canonical spelling of every short string", () => {
    let accepted = 0;
    for (const a of ALPHABET) {
      for (const b of ALPHABET) {
        for (const c of ALPHABET) {
          const text = a + b + c;
          const bytes = fromBase64Url(text);
          if (bytes) {
            accepted += 1;
            expect(toBase64Url(bytes)).toBe(text);
          }
        }
        const pair = fromBase64Url(a + b);
        if (pair) expect(toBase64Url(pair)).toBe(a + b);
      }
      expect(fromBase64Url(a)).toBeNull();
    }
    expect(accepted).toBe(65536);
  });

  it("rejects padding, foreign characters and loose trailing bits", () => {
    for (const text of ["AA==", "AA=", "A+", "A/", "A A", "AB", "AAB", "é"]) {
      expect(fromBase64Url(text)).toBeNull();
    }
  });
});

describe("checks and numbers", () => {
  it("computes CRC-16/CCITT-FALSE", () => {
    expect(crc16(new TextEncoder().encode("123456789"))).toBe(0x29b1);
  });

  it("round-trips varints and refuses overlong or truncated ones", () => {
    const next = random(2);
    const values = [0, 1, 127, 128, 16383, 16384, 2 ** 31, Number.MAX_SAFE_INTEGER];
    for (let round = 0; round < 2000; round += 1) values.push(Math.floor(next() * 2 ** (next() * 53)));
    for (const value of values) {
      expect(new ByteReader(new ByteWriter().varint(value).done()).varint()).toBe(value);
    }
    expect(() => new ByteReader(Uint8Array.of(0x80, 0x00)).varint()).toThrow();
    expect(() => new ByteReader(Uint8Array.of(0x80)).varint()).toThrow();
    expect(() => new ByteReader(Uint8Array.of(0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f)).varint()).toThrow();
  });

  it("writes number-like tokens as numbers and reads each token back only from its own form", () => {
    const any = /^[\w-]{1,24}$/;
    for (const token of ["0", "7", "123456789012345", "1234567890123456", "007", "a", "dark-blue", "x".repeat(24)]) {
      expect(new ByteReader(new ByteWriter().token(token).done()).token(24, any)).toBe(token);
    }
    const spelled = new ByteWriter().varint(3).ascii("12").done();
    expect(() => new ByteReader(spelled).token(24, any)).toThrow();
  });
});

describe("sealed links", () => {
  const readTwo = (reader: ByteReader) => [reader.byte(), reader.byte()];

  it("rejects a wrong version, a bad check, a short link and trailing bytes", () => {
    const sealed = sealLink(1, (writer) => writer.byte(5).byte(6));
    expect(openLink(sealed, 1, readTwo)).toEqual([5, 6]);
    expect(openLink(sealed, 2, readTwo)).toBeNull();
    expect(openLink(sealLink(1, (writer) => writer.byte(5).byte(6).byte(7)), 1, readTwo)).toBeNull();
    expect(openLink(sealLink(1, (writer) => writer.byte(5)), 1, readTwo)).toBeNull();
    for (let cut = 0; cut < sealed.length; cut += 1) expect(openLink(sealed.slice(0, cut), 1, readTwo)).toBeNull();
    expect(openLink("", 1, readTwo)).toBeNull();
    expect(openLink(null, 1, readTwo)).toBeNull();
  });
});
