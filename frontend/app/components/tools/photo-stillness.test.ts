import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(here, file), "utf8");

describe("pictures of a character", () => {
  it.each([["photo-scene.ts"], ["PassportPhotoBooth.tsx"], ["UpdateCardPhoto.tsx"], ["../passport/CharacterShot.tsx"]])(
    "never ask for the studio's idle, sway or show-off: %s",
    (file) => {
      expect(read(file)).not.toMatch(/keepIdle|lively|showOff/);
    },
  );

  it.each([["PassportPhotoBooth.tsx"], ["UpdateCardPhoto.tsx"], ["../passport/CharacterShot.tsx"], ["../character/SetPortrait.tsx"], ["../character/set-portraits.ts"]])(
    "never draw the moving character from the account page: %s",
    (file) => {
      expect(read(file)).not.toMatch(/MyAvatar/);
    },
  );

  it.each([["UpdateCardPhoto.tsx"], ["../passport/CharacterShot.tsx"]])("are taken with the pose frozen: %s", (file) => {
    expect(read(file)).toMatch(/^\s+frozen$/m);
  });

  it("keeps those for the studio alone", () => {
    expect(read("../studio/NeighborStudio.tsx")).toContain("{ keepIdle: true }");
    expect(read("../studio/StudioApp.tsx")).toContain("lively={person !== null}");
  });
});
