import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import type { Entity, Islet } from "@/types/game-data";
import {
  homeZone,
  isletGalaxy,
  isletKey,
  isletPage,
  withoutEncounterPrefix,
  isletsWithoutRow,
  rowIsletName,
  rowsWithoutPage,
  withIsletRows,
  withRowRefs,
  zoneCell,
  zoneRow,
  zoneSection,
} from "./islets";

function islet(name: string): Islet {
  return {
    id: `islet.${name}`,
    slug: name,
    kind: "islet",
    catalogNo: 1,
    name: { eng: name },
    description: { eng: "" },
    visibility: "public",
    type: "other",
    unlock: { value: null },
    creatures: [],
    specialties: [],
  };
}

const row = (name: string) => ({ islet: { eng: name, jpn: "しま" }, unlock: { eng: "Later" } });

describe("isletPage", () => {
  const pages: Entity[] = [islet("Ashen Ore Islet"), islet("Snowmine Islet")];

  it("finds the islet by its English name whatever the spacing and case", () => {
    expect(isletPage(pages, " ashen ore islet ")?.slug).toBe("Ashen Ore Islet");
    expect(isletPage(pages, "Orchard Islet")).toBeUndefined();
    expect(isletPage(pages, undefined)).toBeUndefined();
    expect(isletPage(pages, "")).toBeUndefined();
  });

  it("reads the English islet name of a table row", () => {
    expect(rowIsletName(row("Snowmine Islet"))).toBe("Snowmine Islet");
    expect(rowIsletName({ islet: "Snowmine Islet" })).toBeUndefined();
    expect(rowIsletName({})).toBeUndefined();
  });

  it("splits islets and rows by whether the other side names them", () => {
    const rows = [row("Snowmine Islet"), row("Orchard Islet")];
    expect(isletsWithoutRow(pages, rows).map((page) => page.slug)).toEqual(["Ashen Ore Islet"]);
    expect(rowsWithoutPage(rows, pages).map(rowIsletName)).toEqual(["Orchard Islet"]);
    expect(isletsWithoutRow(pages, [])).toEqual(pages);
    expect(rowsWithoutPage(rows, [])).toEqual(rows);
  });
});

describe("zoneSection", () => {
  const section = (id: string) => ({ id, title: { eng: id }, columns: [], rows: [] });
  const table: DataTable = { title: { eng: "Islets" }, sections: [section("north"), section("south")] };

  it("finds the section an islet's zone names", () => {
    expect(zoneSection(table, { table: "islets", section: "south" })?.id).toBe("south");
  });

  it("has nothing when the table did not load, the section is gone or no zone is set", () => {
    expect(zoneSection(null, { table: "islets", section: "south" })).toBeUndefined();
    expect(zoneSection(table, { table: "islets", section: "east" })).toBeUndefined();
    expect(zoneSection(table, undefined)).toBeUndefined();
  });
});

describe("zoneCell", () => {
  const encounters = {
    id: "encounters",
    title: { eng: "Encounter Islets" },
    columns: [],
    rows: [
      { islet: { eng: "Encounter: Duskshore Islet" }, zone: { eng: "Hexia Zone H83", jpn: "ヘシャH83区" } },
      { islet: { eng: "Encounter: Treelodge Islet" } },
      { islet: { eng: "Encounter: Reef Islet" }, zone: "T31" },
    ],
  };

  it("reads the zone a row names for the islet", () => {
    expect(zoneCell(encounters, " encounter: duskshore islet ")?.jpn).toBe("ヘシャH83区");
  });

  it("has nothing when the row, the cell or the section is missing", () => {
    expect(zoneCell(encounters, "Encounter: Treelodge Islet")).toBeUndefined();
    expect(zoneCell(encounters, "Encounter: Reef Islet")).toBeUndefined();
    expect(zoneCell(encounters, "Garden Islet")).toBeUndefined();
    expect(zoneCell(encounters, undefined)).toBeUndefined();
    expect(zoneCell(undefined, "Encounter: Duskshore Islet")).toBeUndefined();
  });
});

describe("encounter islet names", () => {
  it("drops the encounter label in every script", () => {
    expect(withoutEncounterPrefix("Encounter: Fruit-Laden Islet")).toBe("Fruit-Laden Islet");
    expect(withoutEncounterPrefix("出会い・即興劇の島")).toBe("即興劇の島");
    expect(withoutEncounterPrefix("Begegnung – Baumhausinsel")).toBe("Baumhausinsel");
    expect(withoutEncounterPrefix("Encuentro: islastro Improvisación Teatral")).toBe("Islastro Improvisación Teatral");
    expect(withoutEncounterPrefix("Cơ Duyên - Đảo Sân Khấu Ngẫu Hứng")).toBe("Đảo Sân Khấu Ngẫu Hứng");
  });

  it("leaves plain names alone", () => {
    expect(withoutEncounterPrefix("Twin Beach Islet")).toBe("Twin Beach Islet");
  });

  it("matches pages to rows with or without the label", () => {
    expect(isletKey("Encounter: Treelodge Islet")).toBe(isletKey("Treelodge Islet"));
  });
});

describe("withRowRefs", () => {
  it("puts the table row first and keeps the page's own extras", () => {
    const own = [{ id: "forage.1", kind: "forage" as const }, { id: "forage.9", kind: "forage" as const }];
    const cell = [
      { ref: "forage.1", name: { eng: "A" } },
      { ref: "forage.2", name: { eng: "B" } },
      { name: { eng: "Loose" } },
    ];
    expect(withRowRefs(own, cell).map((ref) => ref.id)).toEqual(["forage.1", "forage.2", "forage.9"]);
    expect(withRowRefs(own, undefined).map((ref) => ref.id)).toEqual(["forage.1", "forage.9"]);
  });
});

describe("zoneRow", () => {
  it("finds the table row of an islet by its plain name", () => {
    const section = { id: "z", title: { eng: "Z" }, columns: [], rows: [{ islet: { eng: "Encounter: Moon Islet" } }] };
    expect(zoneRow(section, "Moon Islet")).toBe(section.rows[0]);
    expect(zoneRow(section, "Sun Islet")).toBeUndefined();
    expect(zoneRow(undefined, "Moon Islet")).toBeUndefined();
  });
});

describe("withIsletRows", () => {
  const table: DataTable = {
    title: {},
    sections: [{ id: "hexia-h83", title: {}, columns: [], rows: [{ ...row("Lakeheart Islet"), specialties: [{ ref: "forage.1", name: {} }], creatures: [{ ref: "critter.2", name: {} }] }] }],
  };

  it("gives a listed islet the same specialties and creatures its page reads from the table", () => {
    const listed = { ...islet("Lakeheart Islet"), zone: { table: "islets", section: "hexia-h83" }, creatures: [{ kind: "critter" as const, id: "critter.2" }] };
    const [found] = withIsletRows([listed], table) as Islet[];
    expect(found.specialties).toEqual([{ kind: "forage", id: "forage.1" }]);
    expect(found.creatures).toEqual([{ kind: "critter", id: "critter.2" }]);
  });

  it("leaves an islet alone when the table can't be read or has no row for it", () => {
    const listed = { ...islet("Elsewhere Islet"), zone: { table: "islets", section: "hexia-h83" } };
    expect(withIsletRows([listed], null)).toEqual([listed]);
    expect(withIsletRows([listed], table)).toEqual([listed]);
  });
});

describe("the zone an encounter islet turns up in", () => {
  const table: DataTable = {
    title: {},
    sections: [
      { id: "season-of-snowfall-h84", title: { eng: "Season of Snowfall - Hexia Zone H84" }, columns: [], rows: [{ ...row("Snowmine Islet"), galaxy: { eng: "Hexia" } }] },
      { id: "encounters", title: { eng: "Encounters" }, columns: [], rows: [{ islet: { eng: "Encounter: Mineral Maze Islet" }, zone: { eng: "Season of Snowfall - Hexia Zone H84" }, galaxy: { eng: "Taffeh" } }] },
    ],
  };
  const maze = { ...islet("Mineral Maze Islet"), galaxy: "taffeh" as const, zone: { table: "islets", section: "encounters" } };

  it("decides the galaxy, so the page never names two", () => {
    expect(homeZone(table, maze)?.id).toBe("season-of-snowfall-h84");
    expect(isletGalaxy(table, maze)).toBe("hexia");
    expect((withIsletRows([maze], table)[0] as Islet).galaxy).toBe("hexia");
  });

  it("keeps the islet's own galaxy when the table can't be read", () => {
    expect(isletGalaxy(null, maze)).toBe("taffeh");
  });
});
