import { describe, expect, it } from "vitest";
import {
  emojiTile,
  humanize,
  iconGroups,
  neighborStickers,
  REACTIONS,
  slugLabel,
  YELLOW_EMOJIS,
} from "./image-gallery";

const CDN = "https://cdn.miracleparade.com/icons/chat-emojis";

describe("emoji tiles", () => {
  it("points the thumbnail, the full picture and the download name at one file", () => {
    expect(emojiTile("yellow", "hi", "Hi")).toEqual({
      group: "yellow",
      file: "hi",
      label: "Hi",
      thumb: `${CDN}/yellow/hi.webp`,
      full: `${CDN}/yellow/hi.png`,
      download: "petit-planet-chat-emoji-hi.png",
    });
  });

  it("names the download after the label, not the game file", () => {
    const toss = REACTIONS.find((tile) => tile.file === "confettitoss")!;
    expect(toss.label).toBe("Confetti toss");
    expect(toss.full).toBe(`${CDN}/reactions/confettitoss.png`);
    expect(toss.download).toBe("petit-planet-reaction-confetti-toss.png");
    expect(YELLOW_EMOJIS.find((tile) => tile.file === "thumb")?.download).toBe(
      "petit-planet-chat-emoji-thumbs-up.png",
    );
  });

  it("labels the conducting reaction by what it shows", () => {
    const conduct = REACTIONS.find((tile) => tile.file === "naleina");
    expect(conduct).toMatchObject({ label: "Conduct", download: "petit-planet-reaction-conduct.png" });
    expect(REACTIONS.filter((tile) => /nerina|frostia/i.test(`${tile.label} ${tile.download}`))).toEqual([]);
  });

  it("capitalizes plain file names", () => {
    expect(humanize("stunned")).toBe("Stunned");
    expect(humanize("begging_pose")).toBe("Begging pose");
    expect(REACTIONS.find((tile) => tile.file === "train")?.download).toBe(
      "petit-planet-reaction-onwards-tender-train.png",
    );
    expect(slugLabel("Welcome (left)")).toBe("welcome-left");
  });

  it("lists every emoji, sticker and reaction once", () => {
    expect(YELLOW_EMOJIS).toHaveLength(25);
    expect(REACTIONS).toHaveLength(89);
    expect(new Set(REACTIONS.map((tile) => tile.download)).size).toBe(
      REACTIONS.length,
    );
    expect(YELLOW_EMOJIS.find((tile) => tile.file === "redhot")?.label).toBe(
      "Red hot",
    );
    const stickers = neighborStickers((number) => `Sticker ${number}`);
    expect(stickers).toHaveLength(17);
    expect(stickers[0]).toMatchObject({
      label: "Sticker 1",
      full: `${CDN}/neighbors/001.png`,
      download: "petit-planet-sticker-001.png",
    });
  });
});

describe("icon groups", () => {
  it("groups entry icons by kind in site order and links each to its page", () => {
    const groups = iconGroups([
      {
        id: "furniture.1",
        group: "furniture",
        name: "Bench",
        url: "u1",
        page: { kind: "furniture", slug: "bench" },
      },
      {
        id: "neighbor.1",
        group: "neighbor",
        name: "Mobai",
        url: "u2",
        full: "f2",
        page: { kind: "neighbor", slug: "mobai" },
      },
      {
        id: "banner.1",
        group: "banner",
        name: "Pool",
        url: "u3",
        page: { kind: "banner", slug: "pool" },
      },
      { id: "ui.star", group: "ui", name: "Star", url: "u4" },
    ]);
    expect(groups.map((group) => group.kind)).toEqual([
      "neighbor",
      "furniture",
      "ui",
    ]);
    expect(groups[0].tiles[0]).toEqual({
      id: "neighbor.1",
      name: "Mobai",
      url: "u2",
      image: "f2",
      href: "/neighbors/mobai",
    });
    expect(groups[1].tiles[0].image).toBe("u1");
  });
});
