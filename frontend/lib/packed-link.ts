const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LOOKUP = new Map([...ALPHABET].map((char, value) => [char, value]));
const MAX_VARINT_BYTES = 8;
const CHECK_BYTES = 2;
const MAX_LINK_BYTES = 8192;
const DECIMAL_TOKEN = /^(0|[1-9][0-9]{0,14})$/;

export class MalformedLink extends Error {}

export function isDecimalToken(text: string): boolean {
  return DECIMAL_TOKEN.test(text);
}

export function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let at = 0; at < bytes.length; at += 3) {
    const chunk = (bytes[at] << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - at) * 8) / 6));
    for (let index = 0; index < chars; index += 1) out += ALPHABET[(chunk >> (18 - index * 6)) & 63];
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (text.length % 4 === 1 || text.length > Math.ceil((MAX_LINK_BYTES * 4) / 3)) return null;
  const bytes = new Uint8Array(Math.floor((text.length * 6) / 8));
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const char of text) {
    const value = LOOKUP.get(char);
    if (value === undefined) return null;
    held = ((held << 6) | value) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[at] = (held >> bits) & 0xff;
      at += 1;
    }
  }
  if ((held & ((1 << bits) - 1)) !== 0) return null;
  return bytes;
}

export function crc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export class ByteWriter {
  private bytes: number[] = [];

  byte(value: number): this {
    if (!Number.isInteger(value) || value < 0 || value > 255) throw new MalformedLink("byte");
    this.bytes.push(value);
    return this;
  }

  varint(value: number): this {
    if (!Number.isSafeInteger(value) || value < 0) throw new MalformedLink("varint");
    let rest = value;
    while (rest >= 128) {
      this.bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
    return this;
  }

  ascii(text: string): this {
    for (const char of text) {
      const code = char.charCodeAt(0);
      if (char.length !== 1 || code < 33 || code > 126) throw new MalformedLink("ascii");
      this.bytes.push(code);
    }
    return this;
  }

  token(text: string): this {
    if (DECIMAL_TOKEN.test(text)) return this.varint(Number(text) * 2);
    if (text.length === 0) throw new MalformedLink("token");
    return this.varint(text.length * 2 - 1).ascii(text);
  }

  done(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

export class ByteReader {
  private at = 0;

  constructor(private readonly bytes: Uint8Array) {}

  byte(): number {
    if (this.at >= this.bytes.length) throw new MalformedLink("truncated");
    const value = this.bytes[this.at];
    this.at += 1;
    return value;
  }

  varint(): number {
    let value = 0;
    let scale = 1;
    for (let count = 1; count <= MAX_VARINT_BYTES; count += 1) {
      const byte = this.byte();
      value += (byte & 127) * scale;
      if (byte < 128) {
        if (count > 1 && byte === 0) throw new MalformedLink("overlong varint");
        if (!Number.isSafeInteger(value)) throw new MalformedLink("varint range");
        return value;
      }
      scale *= 128;
    }
    throw new MalformedLink("varint length");
  }

  bounded(max: number, min = 0): number {
    const value = this.varint();
    if (value < min || value > max) throw new MalformedLink("out of range");
    return value;
  }

  ascii(length: number): string {
    let text = "";
    for (let count = 0; count < length; count += 1) text += String.fromCharCode(this.byte());
    return text;
  }

  token(maxLength: number, pattern: RegExp): string {
    const tag = this.varint();
    if (tag % 2 === 0) {
      const text = String(tag / 2);
      if (!DECIMAL_TOKEN.test(text) || !pattern.test(text)) throw new MalformedLink("token number");
      return text;
    }
    const length = (tag + 1) / 2;
    if (length > maxLength) throw new MalformedLink("token length");
    const text = this.ascii(length);
    if (DECIMAL_TOKEN.test(text) || !pattern.test(text)) throw new MalformedLink("token text");
    return text;
  }

  end(): void {
    if (this.at !== this.bytes.length) throw new MalformedLink("trailing bytes");
  }
}

export function sealLink(version: number, write: (writer: ByteWriter) => void): string {
  const writer = new ByteWriter().byte(version);
  write(writer);
  const body = writer.done();
  const check = crc16(body);
  const sealed = new Uint8Array(body.length + CHECK_BYTES);
  sealed.set(body);
  sealed[body.length] = check >> 8;
  sealed[body.length + 1] = check & 0xff;
  return toBase64Url(sealed);
}

export function openLink<T>(
  text: string | null | undefined,
  version: number,
  read: (reader: ByteReader) => T,
): T | null {
  if (!text) return null;
  const sealed = fromBase64Url(text);
  if (!sealed || sealed.length < 1 + CHECK_BYTES) return null;
  const body = sealed.subarray(0, sealed.length - CHECK_BYTES);
  const check = (sealed[sealed.length - 2] << 8) | sealed[sealed.length - 1];
  if (crc16(body) !== check || body[0] !== version) return null;
  const reader = new ByteReader(body.subarray(1));
  try {
    const value = read(reader);
    reader.end();
    return value;
  } catch (error) {
    if (error instanceof MalformedLink) return null;
    throw error;
  }
}
