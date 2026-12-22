import { describe, expect, it } from "vitest";
import { usesMeshopt } from "./glb-format";

function glb(json: object): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(text.length / 4) * 4;
  const buffer = new ArrayBuffer(20 + padded);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, padded, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20).set(text);
  return buffer;
}

describe("usesMeshopt", () => {
  it("is true when the file requires meshopt compression", () => {
    expect(usesMeshopt(glb({ extensionsRequired: ["EXT_meshopt_compression"] }))).toBe(true);
  });

  it("is false for a plain file", () => {
    expect(usesMeshopt(glb({ asset: { version: "2.0" }, meshes: [] }))).toBe(false);
  });

  it("is false for bytes too short to hold a header", () => {
    expect(usesMeshopt(new ArrayBuffer(8))).toBe(false);
  });

  it("does not read past the end when the declared length is wrong", () => {
    const buffer = glb({ asset: {} });
    new DataView(buffer).setUint32(12, 9999, true);
    expect(usesMeshopt(buffer)).toBe(false);
  });
});
