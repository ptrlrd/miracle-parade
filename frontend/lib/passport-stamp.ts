export function passportStamp(parts: readonly (string | number | boolean | null | undefined)[]): string {
  let hash = 2166136261;
  for (const char of parts.map((part) => String(part ?? "")).join("\u001f")) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  return hash.toString(36);
}
