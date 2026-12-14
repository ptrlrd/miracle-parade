import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearFoundPending,
  foundChanges,
  keepAddsOnly,
  queueFoundAdds,
  readFound,
  readFoundPending,
  setFound,
  withPending,
} from "./found-store";

function fakeWindow() {
  const items = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    },
    dispatchEvent: () => true,
  });
}

describe("found marks waiting to sync", () => {
  beforeEach(fakeWindow);

  it("records each toggle as the latest change for that entry", () => {
    setFound("neighbor.mochi", "neighbor", true);
    setFound("critter.koi", "critter", true);
    setFound("neighbor.mochi", "neighbor", false);
    expect(readFound()).toEqual({ "critter.koi": "critter" });
    expect(readFoundPending()).toEqual({
      "neighbor.mochi": { op: "remove", kind: "neighbor" },
      "critter.koi": { op: "add", kind: "critter" },
    });
  });

  it("clears only the changes that did not move on while they were sent", () => {
    setFound("neighbor.mochi", "neighbor", true);
    setFound("critter.koi", "critter", true);
    const sent = readFoundPending();
    setFound("critter.koi", "critter", false);
    clearFoundPending(sent);
    expect(readFoundPending()).toEqual({ "critter.koi": { op: "remove", kind: "critter" } });
  });

  it("splits changes into adds and removes, up to a limit", () => {
    const pending = {
      a: { op: "add", kind: "item" },
      b: { op: "remove", kind: "item" },
      c: { op: "add", kind: "crop" },
    } as const;
    expect(foundChanges(pending)).toEqual({ add: { a: "item", c: "crop" }, remove: ["b"] });
    expect(foundChanges(pending, 2)).toEqual({ add: { a: "item" }, remove: ["b"] });
  });

  it("lays waiting changes over the server's marks", () => {
    const server = { kept: "item", dropped: "item" };
    const pending = {
      dropped: { op: "remove", kind: "item" },
      added: { op: "add", kind: "crop" },
    } as const;
    expect(withPending(server, pending)).toEqual({ kept: "item", added: "crop" });
  });

  it("on a first sign-in keeps only adds and queues marks the server lacks", () => {
    setFound("local.only", "item", true);
    setFound("neighbor.mochi", "neighbor", true);
    setFound("old.removal", "item", true);
    setFound("old.removal", "item", false);
    keepAddsOnly();
    queueFoundAdds(readFound(), { "neighbor.mochi": "neighbor" });
    expect(readFoundPending()).toEqual({
      "local.only": { op: "add", kind: "item" },
      "neighbor.mochi": { op: "add", kind: "neighbor" },
    });
  });
});
