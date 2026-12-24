import { describe, expect, it } from "vitest";
import { serialQueue } from "@/lib/passport-queue";
import { saveFlow, type SaveResult } from "@/lib/passport-saves";

interface Draft {
  name: string;
  showUid: boolean;
  theme: string;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup() {
  let draft: Draft = { name: "Pip", showUid: true, theme: "classic" };
  const stored = { ...draft };
  const sent: string[] = [];
  const flow = saveFlow<Draft>(
    {
      get: () => draft,
      set: (update) => {
        draft = update(draft);
      },
    },
    serialQueue(),
  );
  const saved = (result: Draft): SaveResult<Draft> => ({ kind: "saved", value: result });
  return {
    flow,
    stored,
    sent,
    saved,
    draft: () => draft,
    setDraft: (next: Partial<Draft>) => {
      draft = { ...draft, ...next };
    },
  };
}

const tick = () => new Promise((done) => setTimeout(done, 0));

describe("saving a passport", () => {
  it("applies a quick change to the draft at once", async () => {
    const world = setup();
    const gate = deferred<SaveResult<Draft>>();
    const pending = world.flow.quick({ showUid: false }, () => gate.promise);
    expect(world.draft().showUid).toBe(false);
    gate.resolve(world.saved({ ...world.draft() }));
    expect((await pending).kind).toBe("saved");
    expect(world.draft().showUid).toBe(false);
  });

  it("undoes a quick change that fails to the value that was last saved", async () => {
    const world = setup();
    const failed = await world.flow.quick({ showUid: false }, async () => ({ kind: "failed" }));
    expect(failed.kind).toBe("failed");
    expect(world.draft().showUid).toBe(true);
  });

  it("saves only the last of several quick changes to the same setting", async () => {
    const world = setup();
    const gate = deferred<SaveResult<Draft>>();
    const calls: Partial<Draft>[] = [];
    const save = (live: Partial<Draft>) => {
      calls.push(live);
      return live.theme === "night" ? gate.promise : Promise.resolve(world.saved({ ...world.draft() }));
    };
    const a = world.flow.quick({ theme: "night" }, save);
    await tick();
    const b = world.flow.quick({ theme: "paper" }, save);
    const c = world.flow.quick({ theme: "sunset" }, save);
    await tick();
    gate.resolve(world.saved({ ...world.draft() }));
    const results = await Promise.all([a, b, c]);
    expect(calls).toEqual([{ theme: "night" }, { theme: "sunset" }]);
    expect(results.map((each) => each.kind)).toEqual(["saved", "skipped", "saved"]);
    expect(world.draft().theme).toBe("sunset");
  });

  it("ends on the last click after 3, 5 or 7 quick toggles with slow answers", async () => {
    for (const clicks of [3, 5, 7]) {
      const world = setup();
      const saved: boolean[] = [];
      const runs: Promise<unknown>[] = [];
      let want = world.draft().showUid;
      for (let n = 0; n < clicks; n++) {
        want = !want;
        const value = want;
        runs.push(
          world.flow.quick({ showUid: value }, async (live) => {
            await tick();
            saved.push(live.showUid as boolean);
            return world.saved({ ...world.draft(), showUid: live.showUid as boolean });
          }),
        );
      }
      await Promise.all(runs);
      expect(world.draft().showUid).toBe(want);
      expect(saved.at(-1)).toBe(want);
      expect(saved.length).toBeLessThanOrEqual(2);
    }
  });

  it("reverts to the saved value when the last of several toggles fails", async () => {
    const world = setup();
    const a = world.flow.quick({ showUid: false }, async () => ({ kind: "saved", value: world.draft() }));
    const b = world.flow.quick({ showUid: true }, async () => ({ kind: "failed" }));
    await Promise.all([a, b]);
    expect(world.draft().showUid).toBe(true);
    const c = world.flow.quick({ showUid: false }, async () => ({ kind: "failed" }));
    const d = world.flow.quick({ showUid: true }, async () => ({ kind: "failed" }));
    await Promise.all([c, d]);
    expect(world.draft().showUid).toBe(true);
  });

  it("keeps a skipped quick change (nothing was saved yet) and never throws", async () => {
    const world = setup();
    await world.flow.quick({ showUid: false }, async () => ({ kind: "skipped" }));
    expect(world.draft().showUid).toBe(false);
    const thrown = await world.flow.quick({ theme: "night" }, async () => {
      throw new Error("network");
    });
    expect(thrown.kind).toBe("failed");
    expect(world.draft().theme).toBe("classic");
  });

  it("makes a full save wait for a quick save and send the toggled draft", async () => {
    const world = setup();
    const quickGate = deferred<SaveResult<Draft>>();
    const quick = world.flow.quick({ showUid: false }, () => quickGate.promise);
    let seen: Draft | null = null;
    const full = world.flow.full(
      async (draft) => {
        seen = draft;
        world.sent.push("full");
        return world.saved(draft);
      },
      () => undefined,
    );
    await tick();
    expect(world.sent).toEqual([]);
    quickGate.resolve(world.saved(world.draft()));
    await quick;
    await full;
    expect(world.sent).toEqual(["full"]);
    expect(seen).toMatchObject({ showUid: false });
  });

  it("sends the original draft when the quick save before it failed", async () => {
    const world = setup();
    const quickGate = deferred<SaveResult<Draft>>();
    const quick = world.flow.quick({ showUid: false }, () => quickGate.promise);
    let seen: Draft | null = null;
    const full = world.flow.full(
      async (draft) => {
        seen = draft;
        return world.saved(draft);
      },
      () => undefined,
    );
    quickGate.resolve({ kind: "failed" });
    await quick;
    await full;
    expect(seen).toMatchObject({ showUid: true });
  });

  it("does not let a full save revert a quick change made while it runs", async () => {
    const world = setup();
    const fullGate = deferred<SaveResult<Draft>>();
    let adopted: Partial<Draft> | null = null;
    const full = world.flow.full(
      () => fullGate.promise,
      (value, unsettled) => {
        adopted = unsettled;
        world.setDraft({ ...value, ...unsettled });
      },
    );
    await tick();
    const quickGate = deferred<SaveResult<Draft>>();
    const quick = world.flow.quick({ showUid: false }, () => quickGate.promise);
    expect(world.draft().showUid).toBe(false);
    fullGate.resolve(world.saved({ name: "Pip Two", showUid: true, theme: "classic" }));
    await full;
    expect(adopted).toEqual({ showUid: false });
    expect(world.draft()).toMatchObject({ name: "Pip Two", showUid: false });
    quickGate.resolve(world.saved(world.draft()));
    await quick;
    expect(world.draft()).toMatchObject({ name: "Pip Two", showUid: false });
  });

  it("orders saves even when the later request would answer first", async () => {
    const world = setup();
    const order: string[] = [];
    const slow = deferred<SaveResult<Draft>>();
    const a = world.flow.quick({ theme: "night" }, async () => {
      order.push("a-start");
      const result = await slow.promise;
      order.push("a-end");
      return result;
    });
    const b = world.flow.quick({ showUid: false }, async () => {
      order.push("b-start");
      return world.saved(world.draft());
    });
    await tick();
    expect(order).toEqual(["a-start"]);
    slow.resolve(world.saved(world.draft()));
    await Promise.all([a, b]);
    expect(order).toEqual(["a-start", "a-end", "b-start"]);
    expect(world.draft()).toMatchObject({ theme: "night", showUid: false });
  });
});
