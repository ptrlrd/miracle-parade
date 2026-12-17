import { describe, expect, it } from "vitest";
import { profileSeed } from "@/lib/profile-details";

describe("profileSeed", () => {
  it("takes the in-game name, server, planet name and favorite neighbor", () => {
    expect(
      profileSeed({ name: "Mochi Fan", server: "asia", neighbor: "neighbor.yuzu" }, "  Clover Hollow  ", 30),
    ).toEqual({ name: "Mochi Fan", server: "asia", planetName: "Clover Hollow", neighbors: ["neighbor.yuzu"] });
  });

  it("cuts to the profile limits and leaves empty values empty", () => {
    const seed = profileSeed({ name: "x".repeat(40), server: "", neighbor: "" }, "p".repeat(40), 30);
    expect(seed.name).toHaveLength(30);
    expect(seed.planetName).toHaveLength(20);
    expect(seed.neighbors).toEqual([]);
    expect(seed.server).toBe("");
  });
});
