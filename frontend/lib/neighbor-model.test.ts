import { describe, expect, it } from "vitest";
import { neighborModelSources } from "./neighbor-model";

describe("neighborModelSources", () => {
  it("points at the compressed folder and falls back to the original one", () => {
    expect(neighborModelSources("https://cdn.example/icons/models", "neighbor.1013")).toEqual({
      src: "https://cdn.example/icons/models/e2/neighbor.1013.glb",
      fallback: "https://cdn.example/icons/models/e/neighbor.1013.glb",
    });
  });
});
