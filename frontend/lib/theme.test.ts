import { describe, expect, it } from "vitest";
import { chosenLook, LOOK_INIT_SCRIPT, lookFor, otherLook } from "./theme";

function run(values: Record<string, string>, prefersLight: boolean | "broken") {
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
    if (prefersLight === "broken") throw new Error("no media");
    return { matches: prefersLight };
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

  it("follows the system when nothing was chosen, and is dark without a preference", () => {
    expect(lookFor(null, null, true)).toBe("light");
    expect(lookFor(null, null, false)).toBe("dark");
    expect(lookFor(null, "starlight", true)).toBe("light");
    expect(lookFor("dark", null, true)).toBe("dark");
  });

  it("applies the same rules before first paint and tidies the old key", () => {
    expect(run({}, false)).toEqual({ applied: "dark", stored: {} });
    expect(run({}, true)).toEqual({ applied: "light", stored: {} });
    expect(run({}, "broken").applied).toBe("dark");
    expect(run({ "mp-theme": "starlight" }, true)).toEqual({ applied: "light", stored: {} });
    expect(run({ "mp-theme": "daylight" }, false)).toEqual({ applied: "light", stored: { "mp-look": "light" } });
    expect(run({ "mp-look": "dark" }, true)).toEqual({ applied: "dark", stored: { "mp-look": "dark" } });
    expect(run({ "mp-look": "dark", "mp-theme": "daylight" }, true).applied).toBe("dark");
  });
});
