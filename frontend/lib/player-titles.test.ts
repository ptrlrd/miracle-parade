import { describe, expect, it } from "vitest";
import type { DataSection } from "./data-tables";
import { groupTitles } from "./player-titles";

const title = (name: string, unlock?: string) => ({
  name: { eng: name, deu: `${name}-de` },
  ...(unlock ? { unlock: { eng: unlock, deu: `${unlock}-de` } } : {}),
});

const section = (rows: DataSection["rows"]): DataSection => ({ id: "all", title: { eng: "Titles" }, columns: [], rows });

const SAMPLE = section([
  title("Hustling", "A resident title awarded by Loomix Co."),
  title("Fledgling", "Obtained from Omnidex."),
  title("Initiated", "Obtained from Omnidex."),
  title("Manna's", "Obtained at Neighbor Bond Lv. 8."),
  title("Snow-Defying", "Obtained by completing the Season of Snowfall Omnidex."),
  title("Corner", "Obtained by reaching the Rising Creator rank in MiniCorner."),
  title("Downtown", "Obtained by reaching the Elite Creator rank in MiniCorner."),
  title("Morning Star"),
  title("Morning Star"),
  title("The Rain-or-Shine Paragon", "Obtained upon reaching StarDash Delivery Skill Level 6."),
  title("Junior Decorator", "Obtained at Vignette Decorating Skill Lv. 2."),
  title("Expert Decorator", "Obtained at Vignette Decorating Skill Lv. 3."),
  title("Chill-Proof", "Obtained by collecting all snowman shapes"),
  title("Brand New", "Obtained by doing something new."),
]);

describe("player titles", () => {
  it("groups every title by how it is earned and drops none", () => {
    const groups = groupTitles(SAMPLE, "eng");
    expect(groups.map(({ id, count }) => [id, count])).toEqual([
      ["omnidex", 2],
      ["neighbors", 1],
      ["vignettes", 2],
      ["minicorner", 2],
      ["events", 2],
      ["skills", 1],
      ["loomix", 1],
      ["more", 3],
    ]);
  });

  it("says how a title is earned once for all the titles that share it", () => {
    const [omnidex] = groupTitles(SAMPLE, "deu");
    expect(omnidex.lines).toEqual([
      {
        key: "Obtained from Omnidex.",
        unlock: "Obtained from Omnidex.-de",
        titles: [{ name: "Fledgling-de" }, { name: "Initiated-de" }],
      },
    ]);
  });

  it("puts the Decorating Skill level on each Vignette title", () => {
    const vignettes = groupTitles(SAMPLE, "eng").find(({ id }) => id === "vignettes");
    expect(vignettes?.lines).toEqual([
      {
        key: "vignettes",
        unlock: "",
        titles: [
          { name: "Junior Decorator", level: 2 },
          { name: "Expert Decorator", level: 3 },
        ],
      },
    ]);
  });

  it("keeps the sentence of a title it does not recognize", () => {
    const more = groupTitles(SAMPLE, "eng").find(({ id }) => id === "more");
    expect(more?.lines.map(({ unlock, titles }) => [unlock, titles.length])).toEqual([
      ["", 2],
      ["Obtained by doing something new.", 1],
    ]);
  });
});
