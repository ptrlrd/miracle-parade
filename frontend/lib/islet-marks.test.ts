import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./editor-api";
import {
  countSpots,
  hasNear,
  MarkQueue,
  markerOf,
  newSpotId,
  sameMark,
  withMark,
  withWaiting,
  type MarkChange,
  type MarkLink,
  type MarkStore,
} from "./islet-marks";
import type { IsletSpot } from "@/types/game-data";

const star: IsletSpot = { id: "m0000000001", type: "star", x: 1, z: 2, sure: true };

function change(key: string, id = key, over: Partial<MarkChange> = {}): MarkChange {
  return { key, id, islet: "islet.evenbuzz-islet", type: "star", marker: markerOf(star), before: null, ...over };
}

function shelf(start: string | null = null): MarkStore & { text: string | null } {
  const box = {
    text: start,
    read: () => box.text,
    write: (text: string | null) => {
      box.text = text;
    },
  };
  return box;
}

function link(over: Partial<MarkLink> = {}): MarkLink & { send: ReturnType<typeof vi.fn> } {
  let sent = 0;
  return {
    send: vi.fn(async () => `revision-${++sent}`),
    findSaved: async () => null,
    recheck: async () => "editor",
    wait: async () => {},
    ...over,
  } as MarkLink & { send: ReturnType<typeof vi.fn> };
}

describe("spots waiting to be saved", () => {
  it("sends one after the other, forgets what is saved and keeps the revision for undo", async () => {
    const store = shelf();
    const queue = new MarkQueue(link(), store);
    void queue.add(change("a"));
    await queue.add(change("b"));
    expect(queue.current()).toEqual({ waiting: [], trouble: null, stored: true });
    expect([queue.revisionOf("a"), queue.revisionOf("b")]).toEqual(["revision-1", "revision-2"]);
    expect(store.text).toBeNull();
  });

  it("keeps two spots saved offline through a reload and sends each once", async () => {
    const store = shelf();
    const offline = new MarkQueue(link({ send: vi.fn().mockRejectedValue(new TypeError("offline")) }), store);
    await offline.add(change("a"));
    await offline.add(change("b"));
    expect(offline.current().trouble).toBe("failed");
    const online = link();
    const reopened = new MarkQueue(online, store);
    expect(countSpots(reopened.current().waiting)).toBe(2);
    await reopened.flush();
    expect(online.send.mock.calls.map(([sent]) => sent.id)).toEqual(["a", "b"]);
    expect(reopened.current().waiting).toEqual([]);
  });

  it("counts a spot as saved when the first answer got lost, and finds its revision", async () => {
    const queue = new MarkQueue(
      link({
        send: vi.fn().mockRejectedValue(new ApiError(422, "The edit changes nothing.")),
        findSaved: async () => "revision-9",
      }),
      shelf(),
    );
    await queue.add(change("a"));
    expect(queue.current()).toMatchObject({ waiting: [], trouble: null });
    expect(queue.revisionOf("a")).toBe("revision-9");
  });

  it("waits the time the server gives and then saves on its own", async () => {
    const waited: number[] = [];
    const troubles: unknown[] = [];
    const send = vi.fn().mockRejectedValueOnce(new ApiError(429, "Slow down.", 17)).mockResolvedValue("revision-1");
    const queue: MarkQueue = new MarkQueue(
      link({
        send,
        wait: async (seconds) => {
          waited.push(seconds);
          troubles.push(queue.current().trouble);
        },
      }),
      shelf(),
    );
    await queue.add(change("a"));
    expect([waited, troubles]).toEqual([[17], ["slow"]]);
    expect(queue.current()).toMatchObject({ waiting: [], trouble: null });
  });

  it("asks who is signed in before it gives up on a refused save", async () => {
    const refusal = new ApiError(403, "Missing or wrong CSRF token.");
    const renewed = new MarkQueue(link({ send: vi.fn().mockRejectedValueOnce(refusal).mockResolvedValue("r") }), shelf());
    await renewed.add(change("a"));
    expect(renewed.current().waiting).toEqual([]);

    for (const [who, trouble] of [
      ["signedOut", "signedOut"],
      ["member", "notEditor"],
      ["unknown", "failed"],
    ] as const) {
      const queue = new MarkQueue(link({ send: vi.fn().mockRejectedValue(refusal), recheck: async () => who }), shelf());
      await queue.add(change("a"));
      expect(queue.current().trouble).toBe(trouble);
      expect(queue.current().waiting).toHaveLength(1);
    }
  });

  it("lets a deletion through when the map is full, so there is room again", async () => {
    const sent: string[] = [];
    const queue = new MarkQueue(
      link({
        send: vi.fn(async ({ id, marker }: MarkChange) => {
          if (marker && !sent.includes("old")) throw new ApiError(422, "This map is full: it already has 60 spots.");
          sent.push(id);
          return "r";
        }),
      }),
      shelf(),
    );
    await queue.add(change("new"));
    expect(queue.current().trouble).toBe("full");
    await queue.add(change("delete", "old", { marker: null }));
    await queue.flush();
    expect(sent).toEqual(["old", "new"]);
    expect(queue.current()).toMatchObject({ waiting: [], trouble: null });
  });

  it("says when the browser cannot keep spots, and still sends them", async () => {
    const queue = new MarkQueue(link(), {
      read: () => null,
      write: () => {
        throw new Error("blocked");
      },
    });
    expect(queue.current().stored).toBe(false);
    await queue.add(change("a"));
    expect(queue.current().waiting).toEqual([]);
  });

  it("ignores a stored list it cannot read", () => {
    expect(new MarkQueue(link(), shelf("{broken")).current().waiting).toEqual([]);
    expect(new MarkQueue(link(), shelf('[{"id": 3}, null]')).current().waiting).toEqual([]);
  });
});

describe("one map's spots", () => {
  it("adds, moves and removes by id, and keeps an imported picture", () => {
    const pictured = { ...star, picture: "islet-maps/v1/pictures/a.webp" };
    const after = withMark([pictured], star.id, { type: "star", x: 5, z: 5, sure: false });
    expect(after).toEqual([{ ...pictured, x: 5, z: 5, sure: false }]);
    expect(withMark(after, star.id, null)).toEqual([]);
  });

  it("lays unsaved changes of this islet over what the server sent", () => {
    const other = change("b", "m2", { islet: "islet.other" });
    const spots = withWaiting([star], "islet.evenbuzz-islet", [
      change("a", star.id, { marker: null }),
      change("c", "m3"),
      other,
    ]);
    expect(spots.map(({ id }) => id)).toEqual(["m3"]);
  });

  it("warns about the same type within two units, and never about the spot itself", () => {
    expect(hasNear([star], "new", { type: "star", x: 3, z: 2 })).toBe(true);
    expect(hasNear([star], "new", { type: "star", x: 3.1, z: 2 })).toBe(false);
    expect(hasNear([star], "new", { type: "chest", x: 1, z: 2 })).toBe(false);
    expect(hasNear([star], star.id, { type: "star", x: 1, z: 2 })).toBe(false);
  });

  it("sends only what the server takes, and tells a changed spot from an unchanged one", () => {
    expect(markerOf({ ...star, note: { eng: "" }, tiers: [], held: true } as IsletSpot)).toEqual({
      type: "star",
      x: 1,
      z: 2,
      sure: true,
    });
    expect(sameMark(star, { ...star, note: {}, tiers: [] })).toBe(true);
    expect(sameMark(star, { ...star, note: { eng: "By the tree" } })).toBe(false);
  });

  it("sends whether a spot waits for the puzzle help, also when that is turned off", () => {
    expect(markerOf({ ...star, spoiler: true }).spoiler).toBe(true);
    expect(markerOf({ ...star, spoiler: false }).spoiler).toBe(false);
    expect(markerOf(star)).not.toHaveProperty("spoiler");
    expect(sameMark({ ...star, spoiler: true }, { ...star, spoiler: false })).toBe(false);
    expect(sameMark(star, { ...star, spoiler: false })).toBe(true);
  });

  it("makes ids the server accepts", () => {
    expect(newSpotId()).toMatch(/^m[0-9a-f]{10}$/);
  });
});
