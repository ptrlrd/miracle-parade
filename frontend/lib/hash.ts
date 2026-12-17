export function hashOf(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/^#/, ""));
  } catch {
    return "";
  }
}
