import { afterEach, describe, expect, it, vi } from "vitest";
import { findDressCharacter } from "@/lib/dress-characters";
import { DRESS_CHARACTERS } from "@/lib/dress-roster";

vi.mock("@/lib/site", async (original) => ({
  ...(await original<typeof import("@/lib/site")>()),
  MODELS_URL: "https://cdn.example/models",
}));

import { neighborManifestState, reloadNeighborManifest } from "./neighbor-manifest-store";

afterEach(() => vi.unstubAllGlobals());

describe("the manifest of a dress-up neighbor", () => {
  it("asks for the corrected body even when the stored manifest names the old folder", async () => {
    const yunguo = findDressCharacter("yunguo", DRESS_CHARACTERS)!;
    const served = vi.fn(async () => new Response(JSON.stringify({ body: { file: "b/1010.glb" }, pieces: {} })));
    vi.stubGlobal("fetch", served);
    reloadNeighborManifest(yunguo);
    await vi.waitFor(() => expect(neighborManifestState(yunguo).status).toBe("ready"));
    expect(served).toHaveBeenCalledWith("https://cdn.example/models/dressup/mp/1010.json");
    const state = neighborManifestState(yunguo);
    expect(state.status === "ready" && state.manifest.body.file).toBe("b2/1010.glb");
  });
});
