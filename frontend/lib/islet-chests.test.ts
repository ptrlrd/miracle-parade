import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/fixtures";
import {
  chestCount,
  chestsDone,
  ISLET_CHESTS,
  isletChestKey,
  leftToOpen,
  NO_CHEST_VIEW,
  nextChestView,
  tracksChests,
} from "./islet-chests";

const DUNE = "islet.dune";
const REEF = "islet.reef";
const IDS = [DUNE, REEF];
const both = (id: string) => ({ [`${id}:chest`]: "islet", [`${id}:rare-chest`]: "islet" });
const here = () => true;
const elsewhere = () => false;

describe("islet chest marks", () => {
  it("saves each chest under its own key, never under the islet id", () => {
    expect(isletChestKey("islet.ashen-ore-islet", "chest")).toBe("islet.ashen-ore-islet:chest");
    expect(isletChestKey("islet.ashen-ore-islet", "rare-chest")).toBe("islet.ashen-ore-islet:rare-chest");
    expect(chestsDone(DUNE, { [DUNE]: "islet" })).toBe(false);
  });

  it("leaves encounter islets out", () => {
    const { islet: islets } = FIXTURES;
    expect(islets.filter(tracksChests).map(({ slug }) => slug)).toEqual(["minnow-shallows"]);
    expect(tracksChests({ type: "encounter" })).toBe(false);
    expect(tracksChests({ type: "other" })).toBe(true);
  });

  it("counts only the listed islets, each chest on its own", () => {
    const marks = { ...both(DUNE), [`${REEF}:chest`]: "islet", "islet.gone:rare-chest": "islet" };
    expect(ISLET_CHESTS.map((chest) => chestCount(IDS, chest, marks))).toEqual([2, 1]);
  });
});

describe("only the islets that are left", () => {
  const opened = nextChestView(NO_CHEST_VIEW, both(DUNE), IDS, here);

  it("hides an islet that was finished before the filter was turned on", () => {
    expect(IDS.filter((id) => leftToOpen(id, opened))).toEqual([REEF]);
  });

  it("keeps an islet finished while the filter is on, until the filter is turned off and on again", () => {
    const half = nextChestView(opened, { ...both(DUNE), [`${REEF}:chest`]: "islet" }, IDS, here);
    const all = { ...both(DUNE), ...both(REEF) };
    const done = nextChestView(half, all, IDS, here);
    expect(IDS.filter((id) => leftToOpen(id, done))).toEqual([REEF]);
    expect(IDS.filter((id) => leftToOpen(id, nextChestView(done, { ...all }, IDS, elsewhere)))).toEqual([REEF]);
    const off = nextChestView(done, null, IDS, here);
    expect(IDS.filter((id) => leftToOpen(id, nextChestView(off, all, IDS, here)))).toEqual([]);
  });

  it("hides what the account already had when its marks arrive after the page opened", () => {
    const empty = nextChestView(NO_CHEST_VIEW, {}, IDS, elsewhere);
    const read = nextChestView(empty, both(DUNE), IDS, elsewhere);
    expect(IDS.filter((id) => leftToOpen(id, read))).toEqual([REEF]);
  });

  it("brings back an islet whose tick is taken off", () => {
    const undone = nextChestView(opened, { [`${DUNE}:chest`]: "islet" }, IDS, here);
    expect(IDS.filter((id) => leftToOpen(id, undone))).toEqual(IDS);
  });
});
