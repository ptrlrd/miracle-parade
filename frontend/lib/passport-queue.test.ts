import { describe, expect, it } from "vitest";
import { serialQueue } from "./passport-queue";
import { bodyFromState } from "./anonymous-passport";
import type { AnonymousPassportBody, AnonymousPassportState } from "./editor-api";

const BASE: AnonymousPassportState = {
  token: "A".repeat(22),
  player: { name: "Pip", uid: "800712398", server: "asia", starCode: "", neighbor: "" },
  planetName: "",
  friends: [],
  showUid: true,
  shape: "wide",
  theme: "classic",
  hasUid: true,
  kind: "passport",
  expiresAt: "2026-12-30T00:00:00+00:00",
  look: null,
  frame: false,
  prices: { server: null, crops: [] },
  activities: [],
};

function server(delays: number[], failing: Set<number> = new Set()) {
  let saved = { ...BASE };
  let sent = 0;
  return {
    get saved() {
      return saved;
    },
    async post(body: AnonymousPassportBody): Promise<AnonymousPassportState> {
      const at = sent++;
      await new Promise((resolve) => setTimeout(resolve, delays[at] ?? 0));
      if (failing.has(at)) throw new Error("down");
      saved = { ...saved, showUid: body.showUid, shape: body.shape, theme: body.theme };
      return saved;
    },
  };
}

type Change = Partial<Pick<AnonymousPassportBody, "showUid" | "shape" | "theme">>;

function client(fake: ReturnType<typeof server>, queued: boolean) {
  let state = { ...BASE };
  const queue = serialQueue();
  const send = async (from: AnonymousPassportState, changes: Change) => {
    const next = await fake.post(bodyFromState(from, changes));
    state = next;
    return next;
  };
  return {
    get state() {
      return state;
    },
    quick(changes: Change) {
      if (!queued) return send(state, changes).catch(() => null);
      return queue(() => send(state, changes)).catch(() => null);
    },
  };
}

describe("overlapping quick saves", () => {
  it("lose the last action when two saves are sent from the same snapshot and the first lands last", async () => {
    const fake = server([60, 5]);
    const naive = client(fake, false);
    await Promise.all([naive.quick({ theme: "starsea" }), naive.quick({ showUid: false })]);
    expect(fake.saved.showUid).toBe(true);
  });

  it("keep the last action when saves wait for each other, even if the first is slow", async () => {
    const fake = server([60, 5]);
    const queued = client(fake, true);
    await Promise.all([queued.quick({ theme: "starsea" }), queued.quick({ showUid: false })]);
    expect(fake.saved).toMatchObject({ theme: "starsea", showUid: false });
    expect(queued.state).toMatchObject({ theme: "starsea", showUid: false });
  });

  it("applies rapid look and shape changes in the order they were made", async () => {
    const fake = server([40, 30, 20, 10, 0]);
    const queued = client(fake, true);
    await Promise.all([
      queued.quick({ theme: "sunset" }),
      queued.quick({ shape: "tall" }),
      queued.quick({ theme: "night" }),
      queued.quick({ shape: "wide" }),
      queued.quick({ theme: "paper" }),
    ]);
    expect(fake.saved).toMatchObject({ theme: "paper", shape: "wide", showUid: true });
  });

  it("rolls back only the failed change and still applies the later ones", async () => {
    const fake = server([5, 5, 5], new Set([0]));
    const queued = client(fake, true);
    const results = await Promise.all([
      queued.quick({ showUid: false }),
      queued.quick({ theme: "starsea" }),
      queued.quick({ showUid: false }),
    ]);
    expect(results[0]).toBeNull();
    expect(fake.saved).toMatchObject({ theme: "starsea", showUid: false });
  });

  it("never turns the UID back on after the player last turned it off", async () => {
    const fake = server([50, 20, 0, 10]);
    const queued = client(fake, true);
    await Promise.all([
      queued.quick({ showUid: true }),
      queued.quick({ theme: "sunset" }),
      queued.quick({ shape: "tall" }),
      queued.quick({ showUid: false }),
    ]);
    expect(fake.saved.showUid).toBe(false);
    expect(queued.state.showUid).toBe(false);
  });
});
