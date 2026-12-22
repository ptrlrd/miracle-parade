const JSON_CHUNK_OFFSET = 20;
const LENGTH_OFFSET = 12;

export function usesMeshopt(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < JSON_CHUNK_OFFSET) return false;
  const length = new DataView(bytes).getUint32(LENGTH_OFFSET, true);
  const end = Math.min(JSON_CHUNK_OFFSET + length, bytes.byteLength);
  const header = new TextDecoder().decode(new Uint8Array(bytes, JSON_CHUNK_OFFSET, end - JSON_CHUNK_OFFSET));
  return header.includes("EXT_meshopt_compression");
}
