import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

const PLAYER_ONLY = [
  "character-store",
  "readCharacter",
  "setCharacter",
  "useCharacter(",
  "SAVED_LOOKS_KEY",
  "mp-character",
];

describe("the files that run character mode", () => {
  it.each([
    ["NeighborStudio.tsx"],
    ["StudioApp.tsx"],
    ["WardrobePanel.tsx"],
    ["SaveLookDialog.tsx"],
    ["StudioToolbar.tsx"],
    ["../character/neighbor-manifest-store.ts"],
    ["../character/saved-looks-store.ts"],
  ])("do not reach for the player's saved character: %s", (file) => {
    const source = read(file);
    for (const word of PLAYER_ONLY) expect(source).not.toContain(word);
  });

  it("keeps the player's look behind the player wrapper", () => {
    const player = read("PlayerStudio.tsx");
    expect(player).toContain("useCharacter()");
    expect(player).toContain("onApply={setCharacter}");
    expect(read("NeighborStudio.tsx")).toContain("onApply={null}");
    expect(read("NeighborStudio.tsx")).toContain("saved={null}");
  });
});
