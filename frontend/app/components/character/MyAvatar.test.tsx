import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StageQuality } from "@/app/components/model/CharacterStage";
import type { Motion } from "@/app/components/model/character-scene";
import type { CharacterManifest, Look } from "@/lib/character";
import { readAnimIndex, type AnimIndex } from "@/lib/character-actions";
import eng from "@/messages/eng.json";

interface StageProps {
  look: Look;
  motion?: Motion | null;
  quality?: StageQuality;
  autoRotate?: boolean;
  lively?: boolean;
  easeIn?: boolean;
  coveredOnly?: boolean;
}

const page = vi.hoisted(() => ({
  reduced: false,
  saved: null as Look | null,
  actions: { status: "loading" } as { status: string; index?: AnimIndex },
  asked: [] as boolean[],
  stage: null as StageProps | null,
  held: null as number | null,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/app/components/character/character-store", () => ({ useCharacter: () => page.saved }));
vi.mock("@/app/components/character/manifest-store", () => ({
  CHARACTER_URL: "/models/character",
  useCharacterManifest: () => ({ status: "ready", manifest: {} as CharacterManifest }),
}));
vi.mock("@/app/components/character/actions-store", () => ({
  useCharacterActions: (wanted: boolean) => {
    page.asked.push(wanted);
    return page.actions;
  },
}));
vi.mock("@/app/components/studio/studio-ui", () => ({ useReducedMotion: () => page.reduced }));
vi.mock("@/app/components/model/CharacterStage", () => ({
  CharacterStage: (props: StageProps) => {
    page.stage = props;
    return null;
  },
}));
vi.mock("@/lib/character", async (original) => ({
  ...(await original<typeof import("@/lib/character")>()),
  resolveOutfit: () => ({ worn: page.held ? [{ piece: { id: page.held, slot: "handheld" } }] : [] }),
  isHeldPiece: (piece: { slot: string }) => piece.slot === "handheld",
}));

import { MyAvatar } from "./MyAvatar";

const action = (id: string, group: string) => ({
  id,
  group,
  order: 0,
  file: `anim/${id}--00000000.glb`,
  duration: 2,
  names: { eng: id },
});
const index = readAnimIndex({
  version: 2,
  idle: "idle",
  handheldIdle: { default: null, pieces: { "7": "idle-umbrella", "8": "hold-lantern" } },
  groups: ["greet"],
  actions: [action("idle", "idle"), action("idle-umbrella", "idle"), { ...action("hold-lantern", "idle"), duration: 0.1667 }, action("wave", "greet")],
}) as AnimIndex;

function stageOf(): StageProps {
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <MyAvatar returnKey="account" />
    </NextIntlClientProvider>,
  );
  if (!page.stage) throw new Error("The stage was not drawn");
  return page.stage;
}

beforeEach(() => {
  Object.assign(page, { reduced: false, saved: null, held: null, stage: null, asked: [] });
  page.actions = { status: "ready", index };
});

describe("my character", () => {
  it("plays the idle on repeat without being asked", () => {
    const { motion } = stageOf();
    expect(motion).toMatchObject({ playing: true, clip: { id: "idle", loop: true } });
  });

  it("holds an item the way the studio does", () => {
    page.held = 7;
    expect(stageOf().motion?.clip?.id).toBe("idle-umbrella");
  });

  it("spends no frames on a held item's one-pose clip", () => {
    page.held = 8;
    expect(stageOf().motion).toBeNull();
  });

  it("stands in today's pose and downloads no motion when less motion is asked for", () => {
    page.reduced = true;
    expect(stageOf().motion).toBeNull();
    expect(page.asked).toEqual([false]);
  });

  it.each(["loading", "missing"])("stands in today's pose while the motion list is %s", (status) => {
    page.actions = { status };
    expect(stageOf().motion).toBeNull();
  });

  it("is never drawn without its covering clothes", () => {
    expect(stageOf().coveredOnly).toBe(true);
  });

  it("eases from the standing pose into an idle that arrives late", () => {
    expect(stageOf().easeIn).toBe(true);
  });

  it("draws at most 30 frames a second, does not spin, and keeps its framing", () => {
    const stage = stageOf();
    expect(stage.quality?.frameCap).toBe(30);
    expect(stage.autoRotate).toBe(false);
    expect(stage.lively).toBeUndefined();
  });
});
