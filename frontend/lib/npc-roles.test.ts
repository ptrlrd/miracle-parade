import { describe, expect, it } from "vitest";
import { firstSentence, npcPlace, npcRoles } from "@/lib/npc-roles";
import type { Neighbor } from "@/types/game-data";

const npc = (slug: string, description: object, unlock: string | null = null) =>
  ({ slug, description, unlock: { value: unlock ? { eng: unlock } : null } }) as unknown as Neighbor;

describe("NPC places and roles", () => {
  it("groups by where you find them", () => {
    expect(npcPlace(npc("glenn", {}, "Part of your planet's staff: no Starsea encounter needed."))).toBe("planet");
    expect(npcPlace(npc("kookoo", { eng: "Trixie's assistant." }))).toBe("planet");
    expect(npcPlace(npc("fella", { eng: "He is stationed at the Galactic Bazaar." }))).toBe("bazaar");
    expect(npcPlace(npc("kate", { eng: "You meet her during Harpeno's story." }))).toBe("stories");
  });

  it("uses the written role in English and the first sentence of the description elsewhere", async () => {
    const glenn = npc("glenn", { eng: "Glenn sells things. He is small.", fra: "Glenn tient la boutique. Il est petit." });
    expect((await npcRoles("eng"))(glenn)).toBe("Runs Glenn's Goods, where you buy and sell");
    expect((await npcRoles("fra"))(glenn)).toBe("Glenn tient la boutique.");
    expect((await npcRoles("eng"))(npc("someone-new", { eng: "Dr. Who fixes clocks. She waves." }))).toMatch(/^Dr\./);
    expect(firstSentence("", "eng")).toBe("");
  });
});
