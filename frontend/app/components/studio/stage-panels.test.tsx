import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readAnimIndex, type AnimIndex } from "@/lib/character-actions";
import eng from "@/messages/eng.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: () => {} }),
}));

import { BackgroundPanel } from "./BackgroundPanel";
import { PosePanel, nextPose, poseGroups } from "./PosePanel";
import { backgroundPicker } from "./stage-background";
import { closesPanel } from "./stage-panel";

const action = (id: string, group: string, name: string, order = 0) => ({
  id,
  group,
  order,
  file: `anim/${id}--00000000.glb`,
  duration: 1,
  names: { eng: name },
});
const index = readAnimIndex({
  version: 2,
  idle: "idle",
  groups: ["greet", "dance"],
  actions: [action("idle", "idle", "Idle"), action("wave", "greet", "Wave"), action("bow", "greet", "Bow", 1), action("spin", "dance", "Spin")],
}) as AnimIndex;

const draw = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();
const buttons = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes, inner]) => ({
    name: text(inner),
    pressed: /aria-pressed="true"/.test(attributes),
    selected: /aria-selected="true"/.test(attributes),
    busy: /aria-busy="true"/.test(attributes),
    off: /\sdisabled=/.test(attributes),
  }));

const poses = (value: string | null, still = false) =>
  draw(<PosePanel panelId="p" index={index} value={value} still={still} onChange={() => {}} onClose={() => {}} />);

describe("the pose panel", () => {
  it("starts with Stand, then one group at a time", () => {
    const shown = buttons(poses(null));
    expect(shown.map((entry) => entry.name)).toEqual(["Done", "Stand", "Greet 2", "Dance 1", "Wave", "Bow"]);
    expect(shown.filter((entry) => entry.pressed).map((entry) => entry.name)).toEqual(["Stand"]);
  });

  it("opens the group of the pose being held", () => {
    const shown = buttons(poses("spin"));
    expect(shown.filter((entry) => entry.selected).map((entry) => entry.name)).toEqual(["Dance 1"]);
    expect(shown.filter((entry) => entry.pressed).map((entry) => entry.name)).toEqual(["Spin"]);
  });

  it("never locks a pose", () => {
    expect(buttons(poses("wave")).some((entry) => entry.off)).toBe(false);
  });

  it("goes back to standing when the held pose is tapped again", () => {
    expect(nextPose(null, "wave")).toBe("wave");
    expect(nextPose("wave", "bow")).toBe("bow");
    expect(nextPose("wave", "wave")).toBeNull();
  });

  it("says why poses stay still only when motion is off", () => {
    const note = "Your device has motion turned off, so poses stay still.";
    expect(text(poses(null, true))).toContain(note);
    expect(text(poses(null))).not.toContain(note);
  });

  it("has nothing to open for a character without poses", () => {
    expect(poseGroups(null)).toEqual([]);
    expect(poseGroups(index).map((entry) => entry.group)).toEqual(["greet", "dance"]);
  });
});

const backgrounds = (props: Partial<Parameters<typeof BackgroundPanel>[0]> = {}) =>
  draw(
    <BackgroundPanel
      panelId="p"
      value="wardrobe"
      loading={null}
      stage={{ width: 390, height: 304 }}
      onPick={() => {}}
      onClose={() => {}}
      {...props}
    />,
  );
const thumbs = (html: string) => [...html.matchAll(/thumb\/([\w-]+)\.webp/g)].map(([, id]) => id);

describe("the background panel", () => {
  it("starts with Wardrobe, then the plain colors, then the groups", () => {
    const shown = buttons(backgrounds()).map((entry) => entry.name);
    expect(shown.slice(0, 8)).toEqual(["Done", "Wardrobe", "Teal glow", "Meadow", "Night sky", "Pale paper", "Soft colors", "Starry skies"]);
    expect(buttons(backgrounds()).filter((entry) => entry.pressed).map((entry) => entry.name)).toEqual(["Wardrobe"]);
  });

  it("asks for the open group's thumbnails only", () => {
    expect(thumbs(backgrounds())).toHaveLength(12);
    expect(thumbs(backgrounds({ value: "sandy-beach" }))).toEqual([
      "wardrobe",
      "sandy-beach",
      "night-lake",
      "orchard-beach",
      "quiet-shore",
      "night-beach",
    ]);
  });

  it("leaves out what a tall stage would stretch too far", () => {
    const water = buttons(backgrounds({ value: "night-beach", stage: { width: 631, height: 798 } })).map((entry) => entry.name);
    expect(water).not.toContain("Sandy beach");
    expect(water).toContain("Night beach");
  });

  it("marks the one being fetched without calling it chosen", () => {
    const deep = buttons(backgrounds({ loading: "deep-blue" })).find((entry) => entry.name === "Deep blue");
    expect(deep).toMatchObject({ busy: true, pressed: false });
  });
});

describe("picking a background", () => {
  const image = {} as HTMLImageElement;

  it("shows a picture once it is here", async () => {
    const show = vi.fn();
    expect(await backgroundPicker(async () => image)("pink-tree", show)).toBe("shown");
    expect(show).toHaveBeenCalledWith("pink-tree", image);
  });

  it("keeps the one before when a picture does not load", async () => {
    const show = vi.fn();
    expect(await backgroundPicker(async () => null)("pink-tree", show)).toBe("failed");
    expect(show).not.toHaveBeenCalled();
  });

  it("needs no picture for the plain colors and the wardrobe", async () => {
    const load = vi.fn(async () => null);
    const show = vi.fn();
    const pick = backgroundPicker(load);
    expect([await pick("night", show), await pick("wardrobe", show)]).toEqual(["shown", "shown"]);
    expect(load).not.toHaveBeenCalled();
  });

  it("lets the last tap win when an earlier picture is slow", async () => {
    let arrive: (value: HTMLImageElement) => void = () => {};
    const show = vi.fn();
    const pick = backgroundPicker((id) => (id === "pink-tree" ? new Promise((done) => (arrive = done)) : Promise.resolve(image)));
    const slow = pick("pink-tree", show);
    await pick("deep-blue", show);
    arrive(image);
    expect(await slow).toBe("replaced");
    expect(show.mock.calls.map(([id]) => id)).toEqual(["deep-blue"]);
  });
});

describe("Esc", () => {
  const element = (tagName: string, inDialog = false) =>
    ({ tagName, closest: () => (inDialog ? {} : null) }) as unknown as HTMLElement;
  const card = element("BUTTON");
  const shell = { contains: (target: unknown) => target === card } as unknown as HTMLElement;

  it("closes the panel from the studio, not from a dialog or the rest of the page", () => {
    expect(closesPanel(card, shell)).toBe(true);
    expect(closesPanel(element("BODY"), shell)).toBe(true);
    expect(closesPanel(element("BUTTON", true), shell)).toBe(false);
    expect(closesPanel(element("INPUT"), shell)).toBe(false);
  });
});
