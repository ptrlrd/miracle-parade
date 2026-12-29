import { describe, expect, it } from "vitest";
import { makeCard } from "./share-card-state";

const blob = new Blob(["picture"], { type: "image/png" });

describe("making the share picture", () => {
  it("ends ready with something to show", async () => {
    const card = await makeCard(async () => blob);
    expect(card).toMatchObject({ status: "ready", blob });
  });

  it("ends failed when drawing throws, rejects or never finishes", async () => {
    expect(await makeCard(() => Promise.reject(new Error("no canvas")))).toEqual({ status: "failed" });
    expect(
      await makeCard(() => {
        throw new Error("no stage");
      }),
    ).toEqual({ status: "failed" });
    expect(await makeCard(() => new Promise(() => {}), 5)).toEqual({ status: "failed" });
  });
});
