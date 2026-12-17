import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { clientMessages, SERVER_ONLY_MESSAGES } from "./client-messages";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const IMPORT = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
const READS_MESSAGES = /useTranslations|useMessages/;

function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.includes(".test.") ? [path] : [];
  });
}

function target(owner: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(owner), spec) : null;
  if (!base) return null;
  const options = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")];
  return options.find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
}

function clientFiles(): string[] {
  const all = ["app", "lib", "i18n"].flatMap((folder) => sources(join(ROOT, folder)));
  const seen = new Set<string>();
  const waiting = all.filter((path) => /^\s*["']use client["']/.test(readFileSync(path, "utf8")));
  while (waiting.length > 0) {
    const path = waiting.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const [, spec] of readFileSync(path, "utf8").matchAll(IMPORT)) {
      const next = target(path, spec);
      if (next && !seen.has(next)) waiting.push(next);
    }
  }
  return [...seen];
}

describe("the messages sent to the browser", () => {
  it("leave out only the sections no browser component reads", () => {
    const files = clientFiles().filter((path) => READS_MESSAGES.test(readFileSync(path, "utf8")));
    expect(files.length).toBeGreaterThan(20);
    for (const path of files) {
      const text = readFileSync(path, "utf8");
      for (const name of SERVER_ONLY_MESSAGES) {
        expect(new RegExp(`\\b${name}\\b`).test(text), `${path} mentions ${name}`).toBe(false);
      }
    }
  }, 30000);

  it("keep every other section and exist in the message file", () => {
    const messages = JSON.parse(readFileSync(join(ROOT, "messages", "eng.json"), "utf8"));
    for (const name of SERVER_ONLY_MESSAGES) expect(messages).toHaveProperty(name);
    const sent = clientMessages(messages);
    expect(Object.keys(sent)).toHaveLength(Object.keys(messages).length - SERVER_ONLY_MESSAGES.length);
    expect(sent).toHaveProperty("nav");
  });
});
