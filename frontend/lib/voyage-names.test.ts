import { describe, expect, it } from "vitest";
import { labelNames } from "./voyage-names";

function shown(names: string[]): string[] {
  const map = labelNames(names);
  return names.map((name) => map.get(name) as string);
}

describe("islet label names", () => {
  it("drops a trailing word every islet shares", () => {
    expect(shown(["Cabin Islet", "Home of Yesteryear Islet", "Reef Islet", "Garden Islet"])).toEqual([
      "Cabin",
      "Home of Yesteryear",
      "Reef",
      "Garden",
    ]);
    expect(shown(["Seeherz-Insel", "Ufer-Insel", "Garten-Insel", "Riff-Insel"])).toEqual([
      "Seeherz",
      "Ufer",
      "Garten",
      "Riff",
    ]);
  });

  it("drops a leading word every islet shares", () => {
    expect(shown(["Îlot Poussirai", "Îlot Jardin d'ail", "Îlot Centrelac", "Îlot Bormer"])).toEqual([
      "Poussirai",
      "Jardin d'ail",
      "Centrelac",
      "Bormer",
    ]);
  });

  it("keeps names that are one word, that do not share the word, or would be left empty", () => {
    expect(shown(["湖心岛", "灰烬岛", "水车岛"])).toEqual(["湖心岛", "灰烬岛", "水车岛"]);
    expect(shown(["Cabin Islet", "Reef", "Garden Isle", "Lake Isle"])).toEqual([
      "Cabin Islet",
      "Reef",
      "Garden Isle",
      "Lake Isle",
    ]);
    expect(shown(["Islet", "Reef Islet", "Cabin Islet", "Lake Islet"])).toEqual(["Islet", "Reef", "Cabin", "Lake"]);
  });

  it("strips only the word that most islets share", () => {
    expect(shown(["Cabin Islet", "Reef Islet", "Garden Islet", "Lake Station"])).toEqual([
      "Cabin",
      "Reef",
      "Garden",
      "Lake Station",
    ]);
  });
});
