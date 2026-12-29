import { describe, expect, it } from "vitest";
import { decodeStudioParams, fullSearch, readManifest, studioLinkParams, type CharacterManifest } from "./character";
import {
  filterIndex,
  isMenuAction,
  menuGroups,
  readAnimIndex,
  resolveAction,
  restrictPose,
  type AnimIndex,
} from "./character-actions";
import { findDressCharacter, withWho } from "./dress-characters";
import { DRESS_CHARACTERS } from "./dress-roster";
import { studioPolicy } from "./studio-policy";
import { createStudioState } from "./studio-state";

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
    names: { eng: id },
    still: { pose: [{ bone: "Bip001 R UpperArm", rotation: [0, 0, 0, 1] }], hips: [0, -0.1, 0] },
    ...extra,
  };
}

const INDEX = readAnimIndex({
  version: 2,
  fps: 30,
  idle: "idle",
  handheldIdle: { default: "hold", pieces: { "61000": "hold" } },
  groups: ["greet", "dance", "rest"],
  actions: [
    action("idle", { group: "idle" }),
    action("hold", { group: "idle", menu: false }),
    action("wave", { group: "greet", order: 20 }),
    action("bow", { group: "greet", order: 10, loop: false }),
    action("dance-1", { group: "dance", loop: false }),
    action("sit", { group: "rest" }),
  ],
}) as AnimIndex;

function raw(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null };
}

function manifestWith(poses: unknown): CharacterManifest {
  return readManifest({
    body: { file: "b/11.glb" },
    slots: [{ id: "top", label: { eng: "top" } }],
    pieces: { "101": raw("top"), "102": raw("top") },
    poses,
  }) as CharacterManifest;
}

describe("the poses a manifest offers", () => {
  it("keeps valid ids once each and drops everything else", () => {
    expect(manifestWith(["wave", "bow", "wave", "Bad Id", 3, null, "dance-1"]).poses).toEqual(["wave", "bow", "3", "dance-1"]);
    expect(manifestWith(["", "x".repeat(30), "../evil"]).poses).toEqual([]);
  });

  it("offers none when the field is absent or not a list", () => {
    expect(manifestWith(undefined).poses).toEqual([]);
    expect(manifestWith("wave").poses).toEqual([]);
    expect(manifestWith({ wave: true }).poses).toEqual([]);
  });
});

describe("filtering the pose index for a character", () => {
  it("keeps only the allowed actions and the groups that still have one", () => {
    const filtered = filterIndex(INDEX, ["wave", "dance-1", "missing"]);
    expect(filtered.actions.map((entry) => entry.id)).toEqual(["wave", "dance-1"]);
    expect(filtered.groups).toEqual(["greet", "dance"]);
    expect(filtered.groups).not.toContain("rest");
    expect(menuGroups(filtered).map((group) => group.group).sort()).toEqual(["dance", "greet"]);
  });

  it("removes the idle for a still picture even when it is named as allowed", () => {
    const filtered = filterIndex(INDEX, ["idle", "hold", "wave"]);
    expect(filtered.idle).toBeNull();
    expect(filtered.handheldIdle).toEqual({ default: null, pieces: {} });
    expect(menuGroups(filtered).some((group) => group.group === "idle")).toBe(false);
  });

  it("leaves nothing to pick when no pose is allowed", () => {
    const filtered = filterIndex(INDEX, []);
    expect(filtered.actions).toEqual([]);
    expect(filtered.groups).toEqual([]);
  });

  it("keeps the idle in the studio for a Neighbor whose poses list it", () => {
    const filtered = filterIndex(INDEX, ["idle", "hold", "wave", "bow"], { keepIdle: true });
    expect(filtered.idle).toBe("idle");
    expect(filtered.handheldIdle).toEqual({ default: null, pieces: {} });
    expect(resolveAction(filtered, [], null).clip?.id).toBe("idle");
    expect(menuGroups(filtered)[0].actions.map((entry) => entry.id)).toEqual(["idle"]);
    expect(isMenuAction(filtered, "idle")).toBe(false);
  });

  it("leaves a Neighbor still when the poses do not list the idle", () => {
    const filtered = filterIndex(INDEX, ["wave", "bow"], { keepIdle: true });
    expect(filtered.idle).toBeNull();
    expect(resolveAction(filtered, [], null).clip).toBeNull();
    expect(resolveAction(filtered, [], "bow").rest).toBeNull();
  });

  it("goes back to the idle after a pose that ends", () => {
    const filtered = filterIndex(INDEX, ["idle", "wave", "bow"], { keepIdle: true });
    expect(resolveAction(filtered, [], "bow").rest?.id).toBe("idle");
    expect(resolveAction(filtered, [], "wave").rest).toBeNull();
  });

  it("does not change the index it was given", () => {
    const before = JSON.stringify(INDEX);
    filterIndex(INDEX, ["wave"]);
    expect(JSON.stringify(INDEX)).toBe(before);
  });

  it("plays nothing without a chosen pose and queues no rest clip after a one-shot", () => {
    const filtered = filterIndex(INDEX, ["wave", "bow"]);
    const none = resolveAction(filtered, [], null);
    expect(none.clip).toBeNull();
    expect(none.rest).toBeNull();
    expect(none.still).toBeNull();
    expect(none.handheldVisible).toBe(true);
    const bow = resolveAction(filtered, [], "bow");
    expect(bow.clip?.id).toBe("bow");
    expect(bow.rest).toBeNull();
    expect(isMenuAction(filtered, "sit")).toBe(false);
  });

  it("leaves the player's own resolution with its idle and rest clips", () => {
    expect(resolveAction(INDEX, [], null).clip?.id).toBe("idle");
    expect(resolveAction(INDEX, [], "bow").rest?.id).toBe("idle");
  });
});

describe("poses on arrival and restore", () => {
  const manifest = manifestWith(["wave", "bow"]);

  it("falls back to standing for a pose the character does not offer", () => {
    expect(restrictPose(manifest, true, "wave")).toBe("wave");
    expect(restrictPose(manifest, true, "dance-1")).toBeNull();
    expect(restrictPose(manifest, true, null)).toBeNull();
    expect(restrictPose(manifestWith(undefined), true, "wave")).toBeNull();
  });

  it("leaves the player's pose alone", () => {
    expect(restrictPose(manifestWith(undefined), false, "dance-1")).toBe("dance-1");
    expect(restrictPose(manifest, false, null)).toBeNull();
  });

  it("starts a character on the arrival pose only when it is offered", () => {
    const start = (pose: string) => {
      const link = studioLinkParams(manifest, `?wear=101&pose=${pose}`);
      return createStudioState(manifest, null, { ...link, pose: restrictPose(manifest, true, link.pose) }).action;
    };
    expect(start("bow")).toBe("bow");
    expect(start("dance-1")).toBeNull();
  });
});

describe("share links with a pose", () => {
  const manifest = manifestWith(["wave", "bow"]);
  const look = { pieces: { top: 101 } };

  it("keep the pose in character mode", () => {
    const search = withWho("manna", fullSearch(manifest, look, "wave"));
    expect(search.startsWith("?who=manna&l=")).toBe(true);
    const params = studioLinkParams(manifest, search);
    expect(params.pose).toBe("wave");
    expect(params.ids).toEqual([101]);
  });

  it("drop a pose the character does not offer", () => {
    const params = studioLinkParams(manifest, withWho("manna", fullSearch(manifest, look, "dance-1")));
    expect(restrictPose(manifest, true, params.pose)).toBeNull();
  });

  it("leave links without a pose unchanged", () => {
    const search = withWho("manna", fullSearch(manifest, look, null));
    expect(studioLinkParams(manifest, search).pose).toBeNull();
    expect(decodeStudioParams("?wear=40.50&pose=wave")).toMatchObject({ ids: [40, 50], pose: "wave" });
    expect(decodeStudioParams("?wear=40.50")).toMatchObject({ pose: null });
  });
});

describe("the policy", () => {
  it("offers poses to a character as well as to the player", () => {
    expect(studioPolicy(null).poses).toBe(true);
    expect(studioPolicy(findDressCharacter("manna", DRESS_CHARACTERS)).poses).toBe(true);
  });
});
