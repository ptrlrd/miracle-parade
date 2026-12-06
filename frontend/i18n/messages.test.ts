import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import jpn from "@/messages/jpn.json";

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : keys(value, `${prefix}${key}.`),
  );
}

function slots(message: string): string[] {
  return [...message.matchAll(/\{(\w+)|<(\w+)>/g)].map((m) => m[1] ?? m[2]).sort();
}

function read(tree: Tree, path: string): string {
  let node: string | Tree = tree;
  for (const part of path.split(".")) node = (node as Tree)[part];
  return node as string;
}

const REQUIRED = ["site", "nav", "theme", "home", "kinds", "kindsPlural", "notFound"];

describe("jpn message catalog", () => {
  const engKeys = keys(eng);
  const jpnKeys = new Set(keys(jpn));
  const missing = engKeys.filter((key) => !jpnKeys.has(key));

  it("has no keys that English lacks", () => {
    const known = new Set(engKeys);
    expect([...jpnKeys].filter((key) => !known.has(key))).toEqual([]);
  });

  it("fully translates the home page and site chrome", () => {
    const gaps = missing.filter(
      (key) => REQUIRED.includes(key.split(".")[0]) && key !== "site.name",
    );
    expect(gaps).toEqual([]);
  });

  it("keeps the same placeholders as English", () => {
    const bad = [...jpnKeys].filter(
      (key) => slots(read(jpn, key)).join() !== slots(read(eng, key)).join(),
    );
    expect(bad).toEqual([]);
  });

  it("reports what still falls back to English", () => {
    if (missing.length > 0) {
      console.info(
        `jpn.json: ${missing.length} of ${engKeys.length} keys fall back to English:\n  ${missing.join("\n  ")}`,
      );
    }
    expect(missing.length).toBeLessThan(engKeys.length);
  });
});
