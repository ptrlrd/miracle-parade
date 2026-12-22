import { describe, expect, it } from "vitest";
import { chosenLook, LOOK_INIT_SCRIPT, lookFor, otherLook } from "./theme";

function run(values: Record<string, string>, prefersDark: boolean | "broken") {
  const stored = { ...values };
  let applied = "";
  const storage = {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => {
      stored[key] = value;
    },
    removeItem: (key: string) => {
      delete stored[key];
    },
  };
  const page = { documentElement: { setAttribute: (_name: string, value: string) => (applied = value) } };
  const media = () => {
    if (prefersDark === "broken") throw new Error("no media");
    return { matches: prefersDark };
  };
  new Function("localStorage", "document", "matchMedia", LOOK_INIT_SCRIPT)(storage, page, media);
  return { applied, stored };
}

describe("the light and dark look", () => {
  it("keeps an explicit choice and reads an old daylight pick as light", () => {
    expect(chosenLook("light", null)).toBe("light");
    expect(chosenLook("dark", "daylight")).toBe("dark");
    expect(chosenLook(null, "daylight")).toBe("light");
    expect(chosenLook(null, "starlight")).toBeNull();
    expect(chosenLook("trixie", null)).toBeNull();
    expect(otherLook("dark")).toBe("light");
    expect(otherLook("light")).toBe("dark");
  });

  it("follows the system when nothing was chosen, and is light without a preference", () => {
    expect(lookFor(null, null, true)).toBe("dark");
    expect(lookFor(null, null, false)).toBe("light");
    expect(lookFor(null, "starlight", true)).toBe("dark");
    expect(lookFor("light", null, true)).toBe("light");
  });

  it("applies the same rules before first paint and tidies the old key", () => {
    expect(run({}, true)).toEqual({ applied: "dark", stored: {} });
    expect(run({}, false)).toEqual({ applied: "light", stored: {} });
    expect(run({}, "broken").applied).toBe("light");
    expect(run({ "mp-theme": "starlight" }, false)).toEqual({ applied: "light", stored: {} });
    expect(run({ "mp-theme": "daylight" }, true)).toEqual({ applied: "light", stored: { "mp-look": "light" } });
    expect(run({ "mp-look": "dark" }, true)).toEqual({ applied: "dark", stored: { "mp-look": "dark" } });
    expect(run({ "mp-look": "dark", "mp-theme": "daylight" }, true).applied).toBe("dark");
  });
});
