import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKLISTS_MAX, addNamedPiece, setHave, tickPiece } from "@/lib/checklists";

const KEY = "mp-checklists";
const CHAIR = "furniture.10";

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
  vi.stubGlobal("window", {
    localStorage: storage,
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  return { data, storage };
}

async function load() {
  vi.resetModules();
  return import("./checklist-store");
}

type Store = Awaited<ReturnType<typeof load>>;

function make(store: Store, title = "", qty = 1): string | null {
  store.changeDraft((draft) => {
    let pieces = draft.pieces;
    for (let at = 0; at < qty; at += 1) pieces = addNamedPiece(pieces, CHAIR, "Chair");
    return { ...draft, title, pieces };
  });
  return store.startChecklist("My blueprint");
}

describe("the checklist store", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the draft while it is being made and clears it on start", async () => {
    const { data } = stubStorage();
    const first = await load();
    first.changeDraft((draft) => ({ ...draft, title: " Garden ", pieces: addNamedPiece([], CHAIR, "Chair") }));
    const reloaded = await load();
    expect(reloaded.readChecklists().draft.pieces).toHaveLength(1);
    const id = reloaded.startChecklist("My blueprint")!;
    expect(reloaded.readChecklists().draft.pieces).toEqual([]);
    expect(JSON.parse(data.get(KEY)!)[id]).toMatchObject({
      id,
      title: "Garden",
      source: { type: "own", id: "" },
      pieces: [{ ref: CHAIR, qty: 1, name: "Chair" }],
      have: {},
    });
  });

  it("names a checklist without a name and refuses one without pieces", async () => {
    stubStorage();
    const store = await load();
    expect(store.startChecklist("My blueprint")).toBeNull();
    const id = make(store)!;
    expect(store.readChecklists().lists[id].title).toBe("My blueprint");
  });

  it("keeps ticks and counts after a reload", async () => {
    stubStorage();
    const store = await load();
    const id = make(store, "Garden", 6)!;
    store.changeChecklist(id, (list) => setHave(list, CHAIR, 2));
    store.changeChecklist(id, (list) => tickPiece(list, CHAIR, true));
    const reloaded = await load();
    expect(reloaded.readChecklists().lists[id].have[CHAIR]).toBe(6);
    reloaded.changeChecklist(id, (list) => tickPiece(list, CHAIR, false));
    expect(reloaded.readChecklists().lists[id].have[CHAIR]).toBe(2);
  });

  it("stops at the most checklists and keeps the draft", async () => {
    stubStorage();
    const store = await load();
    for (let at = 0; at < CHECKLISTS_MAX; at += 1) expect(make(store, `List ${at}`)).not.toBeNull();
    expect(make(store, "One too many")).toBeNull();
    expect(Object.keys(store.readChecklists().lists)).toHaveLength(CHECKLISTS_MAX);
    expect(store.readChecklists().draft.title).toBe("One too many");
  });

  it("removes a checklist and brings it back with its ticks", async () => {
    const { data } = stubStorage();
    const store = await load();
    const id = make(store, "Garden")!;
    store.changeChecklist(id, (list) => tickPiece(list, CHAIR, true));
    store.removeChecklist(id);
    expect(store.readChecklists().lists).toEqual({});
    expect(store.readChecklists().removed?.title).toBe("Garden");
    expect(JSON.parse(data.get(KEY)!)).toEqual({});
    store.restoreChecklist();
    expect(store.readChecklists().removed).toBeNull();
    expect(JSON.parse(data.get(KEY)!)[id].have).toEqual({ [CHAIR]: 1 });
  });

  it("starts empty from broken storage and can save again", async () => {
    const { data } = stubStorage({ [KEY]: "{not json" });
    const store = await load();
    expect(store.readChecklists()).toMatchObject({ ready: true, saving: true, lists: {} });
    const id = make(store)!;
    expect(Object.keys(JSON.parse(data.get(KEY)!))).toEqual([id]);
  });

  it("works without storage and says it is not saving", async () => {
    const { storage } = stubStorage();
    storage.getItem = () => {
      throw new Error("blocked");
    };
    storage.setItem = () => {
      throw new Error("blocked");
    };
    const store = await load();
    expect(store.readChecklists()).toMatchObject({ ready: true, saving: false });
    const id = make(store)!;
    store.changeChecklist(id, (list) => tickPiece(list, CHAIR, true));
    expect(store.readChecklists().lists[id].have).toEqual({ [CHAIR]: 1 });
    expect(store.readChecklists().saving).toBe(false);
  });

  it("builds on what another tab saved", async () => {
    stubStorage();
    const here = await load();
    const id = make(here, "Garden")!;
    const there = await load();
    const other = make(there, "Kitchen")!;
    here.changeChecklist(id, (list) => tickPiece(list, CHAIR, true));
    expect(Object.keys(here.readChecklists().lists).sort()).toEqual([id, other].sort());
  });
});
