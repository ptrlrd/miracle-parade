import { describe, expect, it } from "vitest";
import { sceneOf } from "@/lib/set-art";
import type { Entity } from "@/types/game-data";

const set = (scene?: object, kind = "furniture-set") => ({ id: "set.1", kind, ...(scene ? { scene } : {}) }) as unknown as Entity;
const own = { card: "https://cdn.miracleparade.com/icons/a-640.webp", full: "https://cdn.miracleparade.com/icons/a.webp" };

describe("a set's scene picture", () => {
  it("is used only when both sizes come from the picture host", () => {
    expect(sceneOf(set(own))).toEqual(own);
    expect(sceneOf(set({ ...own, full: "https://example.com/a.webp" }))).toBeNull();
    expect(sceneOf(set({ ...own, card: "https://cdn.miracleparade.com.example.com/a.webp" }))).toBeNull();
    expect(sceneOf(set())).toBeNull();
    expect(sceneOf(set(own, "outfit-set"))).toBeNull();
    expect(sceneOf(undefined)).toBeNull();
  });
});
