import { describe, expect, it } from "vitest";
import type { CharacterPiece } from "./character";
import {
  actionName,
  effectiveIdle,
  isMenuAction,
  menuGroups,
  readAnimIndex,
  resolveAction,
  showOffAction,
  type AnimIndex,
} from "./character-actions";

const NAMES = { eng: "Name" };

function action(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    group: "emote",
    order: 10,
    menu: true,
    file: `anim/${id}--0123abcd.glb`,
    loop: true,
    duration: 1.5,
    handheld: "show",
    slots: [],
    official: false,
    names: { ...NAMES, eng: id },
    still: { pose: [{ bone: "Bip001 R UpperArm", rotation: [0, 0, 0, 1] }], hips: [0, -0.1, 0] },
    ...extra,
  };
}

const RAW = {
  version: 2,
  fps: 30,
  idle: "idle",
  handheldIdle: { default: "hold", pieces: { "61000": "hold-lantern", "61001": "ghost", x: "hold" } },
  groups: ["display", "greet", "emote", "dance", "rest"],
  actions: [
    action("idle", { group: "idle", names: { eng: "Idle", jpn: "待機" } }),
    action("hold", { group: "idle", menu: false }),
    action("hold-lantern", { group: "idle", menu: false }),
    action("wave", { group: "greet", order: 20, handheld: "hide", names: { eng: "Wave", fra: "Saluer" } }),
    action("bow", { group: "greet", order: 10 }),
    action("dance-1", { group: "dance", order: 1, loop: false }),
    action("show-hat", { group: "display", slots: ["hat"] }),
    action("Bad Id"),
    action("no-file", { file: "../evil.glb" }),
    action("no-name", { names: { jpn: "名前" } }),
    action("strange", { group: "parade" }),
    action("wave", { group: "rest" }),
  ],
};

const index = readAnimIndex(RAW) as AnimIndex;

function piece(id: number, attach: string | null = null): CharacterPiece {
  return {
    id,
    file: `p/${id}.glb`,
    ref: `clothing.${id}`,
    name: { eng: String(id) },
    slot: attach ? "handheld" : "top",
    hides: [],
    attach,
    blocks: [],
    hairVariant: null,
    variants: {},
    gameSlots: [],
    cover: {},
    parts: {},
    recolor: null,
    fit: null,
    starter: false,
  };
}

describe("readAnimIndex", () => {
  it("rejects anything but a version 2 index", () => {
    for (const raw of [null, [], {}, { version: 1, clips: { idle: { file: "anim/idle.glb" } } }, { version: "2" }]) {
      expect(readAnimIndex(raw)).toBeNull();
    }
    expect(readAnimIndex({ version: 2, actions: [] })).toBeNull();
  });

  it("drops invalid actions and keeps the valid ones", () => {
    expect(index.actions.map((entry) => entry.id)).toEqual([
      "idle",
      "hold",
      "hold-lantern",
      "wave",
      "bow",
      "dance-1",
      "show-hat",
    ]);
    expect(index.handheldIdle).toEqual({ default: "hold", pieces: { "61000": "hold-lantern" } });
    expect(index.actions[0].still).toEqual({
      pose: [{ bone: "Bip001 R UpperArm", rotation: [0, 0, 0, 1] }],
      hips: [0, -0.1, 0],
    });
  });

  it("keeps the menu working without an idle clip", () => {
    const bare = readAnimIndex({ ...RAW, idle: "gone" }) as AnimIndex;
    expect(bare.idle).toBeNull();
    expect(menuGroups(bare)[0].group).toBe("display");
  });
});

describe("action names", () => {
  it("falls back from the locale to English to the id", () => {
    const wave = index.actions.find((entry) => entry.id === "wave")!;
    expect(actionName(wave, "fra")).toBe("Saluer");
    expect(actionName(wave, "tha")).toBe("Wave");
    expect(actionName({ ...wave, names: {} }, "tha")).toBe("wave");
  });
});

describe("effective idle", () => {
  it("plays idle without a handheld, the hold clip with one, and a mapped clip for a mapped piece", () => {
    expect(effectiveIdle(index, [piece(1)])?.id).toBe("idle");
    expect(effectiveIdle(index, [piece(1), piece(2, "Bip001 R Hand")])?.id).toBe("hold");
    expect(effectiveIdle(index, [piece(61000, "Bip001 R Hand")])?.id).toBe("hold-lantern");
  });
});

describe("resolveAction", () => {
  it("hides the handheld for a clip that says so and shows it for idle", () => {
    const held = [piece(61000, "Bip001 R Hand")];
    expect(resolveAction(index, held, "wave")).toMatchObject({ handheldVisible: false });
    expect(resolveAction(index, held, "wave").clip?.id).toBe("wave");
    expect(resolveAction(index, held, null).clip?.id).toBe("hold-lantern");
    expect(resolveAction(index, held, null).handheldVisible).toBe(true);
  });

  it("refuses unknown, hidden and idle ids as a requested action", () => {
    expect(resolveAction(index, [], "moonwalk").clip?.id).toBe("idle");
    expect(resolveAction(index, [], "hold").clip?.id).toBe("idle");
    expect(isMenuAction(index, "moonwalk")).toBe(false);
    expect(isMenuAction(index, "idle")).toBe(false);
    expect(isMenuAction(index, "dance-1")).toBe(true);
  });

  it("uses the clip's still pose", () => {
    expect(resolveAction(index, [], "bow").still?.hips).toEqual([0, -0.1, 0]);
  });

  it("rests on the plain idle between replays of a one-shot action", () => {
    expect(resolveAction(index, [], "dance-1").rest?.id).toBe("idle");
    expect(resolveAction(index, [], "wave").rest).toBeNull();
    expect(resolveAction(index, [], null).rest).toBeNull();
  });
});

describe("menu", () => {
  it("lists idle first, then the groups in order, sorted, without automatic clips", () => {
    expect(menuGroups(index).map((group) => [group.group, group.actions.map((entry) => entry.id)])).toEqual([
      ["idle", ["idle"]],
      ["display", ["show-hat"]],
      ["greet", ["bow", "wave"]],
      ["dance", ["dance-1"]],
    ]);
  });

  it("finds an action that shows off a slot", () => {
    expect(showOffAction(index, "hat")?.id).toBe("show-hat");
    expect(showOffAction(index, "shoes")).toBeNull();
  });
});
