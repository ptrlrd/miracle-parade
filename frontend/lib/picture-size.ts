export interface PictureSize {
  width: number;
  height: number;
  type: "image/png" | "image/webp";
}

export const PICTURE_HEADER_BYTES = 64;

const PNG_SIGNATURE = "\x89PNG\r\n\x1a\n";

export function pictureSize(bytes: Uint8Array): PictureSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 24 && text(0, 8) === PNG_SIGNATURE) {
    return { width: view.getUint32(16), height: view.getUint32(20), type: "image/png" };
  }
  if (bytes.length < 30 || text(0, 4) !== "RIFF" || text(8, 12) !== "WEBP") return null;
  const uint24 = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  switch (text(12, 16)) {
    case "VP8X":
      return { width: uint24(24) + 1, height: uint24(27) + 1, type: "image/webp" };
    case "VP8L": {
      const packed = view.getUint32(21, true);
      return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1, type: "image/webp" };
    }
    case "VP8 ":
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
        type: "image/webp",
      };
    default:
      return null;
  }
}
