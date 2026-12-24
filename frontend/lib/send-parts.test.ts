import { describe, expect, it } from "vitest";
import { sendInParts } from "@/lib/send-parts";

class Refused extends Error {}

function server(bad: readonly string[], failAt = Infinity) {
  const accepted: string[] = [];
  const refused: string[] = [];
  let calls = 0;
  const run = (all: Record<string, number>) =>
    sendInParts(all, {
      send: async (part) => {
        calls += 1;
        if (calls === failAt) throw new Error("offline");
        if (Object.keys(part).some((id) => bad.includes(id))) throw new Refused();
        return calls;
      },
      refuses: (error) => error instanceof Refused,
      onSent: (part) => accepted.push(...Object.keys(part)),
      onRefused: (part) => refused.push(...Object.keys(part)),
    });
  return { run, accepted, refused, calls: () => calls };
}

const batch = (size: number) => Object.fromEntries(Array.from({ length: size }, (_, at) => [`e.${at}`, at]));

describe("sending a batch the server may refuse", () => {
  it("sends an accepted batch once", async () => {
    const world = server([]);
    expect(await world.run(batch(50))).toBe(1);
    expect(world.accepted).toHaveLength(50);
    expect(world.refused).toEqual([]);
  });

  it("finds the one refused entry of a full batch within a minute's allowance of requests", async () => {
    const world = server(["e.1234"]);
    await world.run(batch(2000));
    expect(world.refused).toEqual(["e.1234"]);
    expect(world.accepted).toHaveLength(1999);
    expect(world.calls()).toBeLessThan(30);
  });

  it("ends when everything is refused, and accounts for every entry", async () => {
    const all = batch(2000);
    const world = server(Object.keys(all));
    expect(await world.run(all)).toBeNull();
    expect(world.refused.sort()).toEqual(Object.keys(all).sort());
    expect(world.calls()).toBeLessThan(30);
  });

  it("stops at any other failure and leaves the rest untouched", async () => {
    const world = server(["e.0"], 4);
    await expect(world.run(batch(8))).rejects.toThrow("offline");
    expect(world.accepted.length + world.refused.length).toBeLessThan(8);
  });
});
