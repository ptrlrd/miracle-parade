import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 60_000 });

const DECODES_OUR_OWN_LINKS = ["lib/sitemap.ts", "lib/voyage-item.ts"];
const FOLDERS = ["app", "cache-handlers", "i18n", "lib"];
const SOURCE = /\.(?:[cm]?js|tsx?)$/;
const TEST = /\.test\.tsx?$/;

function hasUnguardedDecode(source: string): boolean {
  const insideTry: boolean[] = [];
  for (const { 0: token, index } of source.matchAll(/[{}]|\bdecodeURI(?:Component)?\b/g)) {
    if (token === "{") insideTry.push(/\btry\s*$/.test(source.slice(0, index)));
    else if (token === "}") insideTry.pop();
    else if (!insideTry.includes(true)) return true;
  }
  return false;
}

function sources(): string[] {
  const nested = FOLDERS.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" }).map((file) => join(folder, file).replaceAll("\\", "/")),
  );
  return [...nested, "proxy.ts"].filter((file) => SOURCE.test(file) && !TEST.test(file));
}

describe("decoding an address", () => {
  it("tells a guarded call from one that can throw", () => {
    expect(hasUnguardedDecode("const id = decodeURIComponent(window.location.hash.slice(1));")).toBe(true);
    expect(hasUnguardedDecode("parts.map(decodeURIComponent)")).toBe(true);
    expect(hasUnguardedDecode("try { go(); } catch { return decodeURI(raw); }")).toBe(true);
    expect(hasUnguardedDecode("try { return `${a}/${decodeURIComponent(b)}`; } catch { return a; }")).toBe(false);
  });

  it("is always guarded, so a malformed address never takes a page down", () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(500);
    expect(files.filter((file) => hasUnguardedDecode(readFileSync(file, "utf8"))).sort()).toEqual(DECODES_OUR_OWN_LINKS);
  });
});
