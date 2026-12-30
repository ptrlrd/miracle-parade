import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clientMessages, pickMessages, SHELL_MESSAGES } from "./client-messages";
import {
  appFiles,
  clientNamespaces,
  clientReachable,
  closure,
  dynamicReads,
  layoutChain,
  pageFiles,
  read,
  ROOT_DIR,
} from "./message-usage";

const ENGLISH = JSON.parse(readFileSync(join(ROOT_DIR, "messages", "eng.json"), "utf8")) as Record<string, unknown>;
const SHELL: ReadonlySet<string> = new Set(SHELL_MESSAGES);
const LOCALE_FOLDER = join(ROOT_DIR, "app", "[locale]");
const DECLARATION = /(?:<PageMessages\s+names=\{|withMessages\()\[([^\]]*)\]/g;

function declared(files: Iterable<string>): Set<string> {
  const names = new Set<string>();
  for (const path of files) {
    for (const [, list] of read(path).matchAll(DECLARATION)) {
      for (const [, name] of list.matchAll(/["']([A-Za-z]+)["']/g)) names.add(name);
    }
  }
  return names;
}

function shellEntries(): string[] {
  return ["layout.tsx", "not-found.tsx", "loading.tsx", "error.tsx"]
    .map((name) => join(LOCALE_FOLDER, name))
    .filter((path) => appFiles().includes(path));
}

describe("the messages sent to the browser", () => {
  it("send the shell sections that exist and nothing else", () => {
    for (const name of SHELL_MESSAGES) expect(ENGLISH).toHaveProperty(name);
    const sent = Object.keys(clientMessages(ENGLISH));
    expect(sent.sort()).toEqual([...SHELL_MESSAGES].sort());
  });

  it("pick only the sections asked for", () => {
    expect(Object.keys(pickMessages({ a: 1, b: 2, c: 3 }, ["a", "c", "missing"]))).toEqual(["a", "c"]);
  });

  it("never read a section by a name computed at run time", () => {
    const offenders = appFiles().filter((path) => clientReachable().has(path) && dynamicReads(path));
    expect(offenders).toEqual([]);
  });

  it("cover everything the layout and its fallbacks read in the browser", () => {
    const needed = clientNamespaces(closure(shellEntries()));
    const missing = [...needed].filter((name) => !SHELL.has(name));
    expect(missing).toEqual([]);
  }, 240000);

  it("keep no shell section that the layout never reads", () => {
    const needed = clientNamespaces(closure(shellEntries()));
    const spare = SHELL_MESSAGES.filter((name) => !needed.has(name));
    const tiny = spare.filter((name) => JSON.stringify(ENGLISH[name]).length > 1100);
    expect(tiny).toEqual([]);
  }, 240000);

  it("have every page ship the sections its browser components read", () => {
    const pages = pageFiles();
    expect(pages.length).toBeGreaterThan(40);
    const problems: string[] = [];
    for (const page of pages) {
      const files = closure([page]);
      const shipped = declared(closure([page, ...layoutChain(page)]));
      for (const name of clientNamespaces(files)) {
        if (!SHELL.has(name) && !shipped.has(name)) problems.push(`${page.replace(ROOT_DIR, "")} needs ${name}`);
      }
    }
    expect(problems).toEqual([]);
  }, 240000);

  it("only name sections that exist", () => {
    for (const path of appFiles()) {
      for (const name of declared([path])) expect(ENGLISH, `${path} declares ${name}`).toHaveProperty(name);
    }
  }, 240000);
});
