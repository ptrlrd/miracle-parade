import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const IMPORT = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
const DYNAMIC_READ = /useTranslations\(\s*[^"')\s]/;
const WHOLE_CATALOG_READ = /useMessages\(/;

const messageKeys: string[] = Object.keys(JSON.parse(readFileSync(join(ROOT, "messages", "eng.json"), "utf8")));
const cache = new Map<string, string>();

export function read(path: string): string {
  let text = cache.get(path);
  if (text === undefined) {
    text = readFileSync(path, "utf8");
    cache.set(path, text);
  }
  return text;
}

function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.includes(".test.") ? [normalize(path)] : [];
  });
}

function target(owner: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(owner), spec) : null;
  if (!base) return null;
  const options = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")];
  const found = options.find((path) => existsSync(path) && statSync(path).isFile());
  return found ? normalize(found) : null;
}

export function closure(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const waiting = [...entries];
  while (waiting.length > 0) {
    const path = waiting.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const [, spec] of read(path).matchAll(IMPORT)) {
      const next = target(path, spec);
      if (next && !seen.has(next)) waiting.push(next);
    }
  }
  return seen;
}

export const appFiles = (): string[] => ["app", "lib", "i18n"].flatMap((folder) => sources(join(ROOT, folder)));

let reachable: Set<string> | null = null;

export function clientReachable(): Set<string> {
  reachable ??= closure(appFiles().filter((path) => /^\s*["']use client["']/.test(read(path))));
  return reachable;
}

export function dynamicReads(path: string): boolean {
  return DYNAMIC_READ.test(read(path));
}

export function namespacesIn(path: string): Set<string> {
  const text = read(path);
  const found = new Set<string>();
  for (const match of text.matchAll(/useTranslations\(\s*["']([A-Za-z]+)/g)) found.add(match[1]);
  const wholeCatalog = WHOLE_CATALOG_READ.test(text);
  for (const key of messageKeys) {
    if (wholeCatalog && new RegExp(`\\b${key}\\b`).test(text)) found.add(key);
    else if (new RegExp(`["'\`]${key}\\.`).test(text)) found.add(key);
  }
  return found;
}

export function clientNamespaces(files: Iterable<string>): Set<string> {
  const inBrowser = clientReachable();
  const found = new Set<string>();
  for (const path of files) {
    if (inBrowser.has(path)) for (const key of namespacesIn(path)) found.add(key);
  }
  return found;
}

export function pageFiles(): string[] {
  return appFiles().filter((path) => /[\\/]app[\\/]\[locale\][\\/](?:.*[\\/])?page\.tsx$/.test(path));
}

export function layoutChain(page: string): string[] {
  const out: string[] = [];
  let folder = dirname(page);
  const top = join(ROOT, "app", "[locale]");
  for (;;) {
    for (const name of ["layout.tsx", "template.tsx"]) {
      const file = join(folder, name);
      if (existsSync(file)) out.push(normalize(file));
    }
    if (normalize(folder) === normalize(top)) break;
    folder = dirname(folder);
  }
  return out;
}

export const ROOT_DIR = ROOT;
