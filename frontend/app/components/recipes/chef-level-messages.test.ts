import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { flatten } from "@/scripts/message-catalog.mjs";

const FOLDER = join(__dirname, "..", "..", "..", "messages");
const SOURCE = readFileSync(join(__dirname, "ChefLevelSection.tsx"), "utf8");
const KEYS = [...SOURCE.matchAll(/\bt\("([\w.]+)"/g)].map((match) => match[1]);

const locales = readdirSync(FOLDER)
  .filter((name) => name.endsWith(".json") && name !== "eng.json")
  .map((name) => ({
    code: name.replace(/\.json$/, ""),
    flat: flatten(JSON.parse(readFileSync(join(FOLDER, name), "utf8"))) as Record<string, unknown>,
  }));

describe("Chef Levels messages", () => {
  const english = flatten(eng) as Record<string, string>;

  it("only calls keys English defines", () => {
    expect(KEYS.length).toBeGreaterThan(0);
    expect(KEYS.filter((key) => typeof english[key] !== "string")).toEqual([]);
  });

  it("shows the ingredient name beside the quantity in every locale", () => {
    expect(english["chefLevels.needTimes"]).toContain("{name}");
    expect(english["chefLevels.needTimes"]).toContain("{count}");
    for (const { code, flat } of locales) {
      const text = flat["chefLevels.needTimes"];
      expect(typeof text === "string" && text.includes("{name}") && text.includes("{count}"), code).toBe(true);
    }
  });
});
