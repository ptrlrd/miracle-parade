import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/lib/backend", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/backend")>()),
  backendUrl: () => "http://backend.test",
  backendGet: backend.get,
}));

import { getSiblings } from "./api";
import { FIXTURES } from "@/fixtures";

const [first, second, third] = FIXTURES.furniture;

afterEach(() => backend.get.mockReset());

describe("getSiblings", () => {
  it("asks the backend for the two neighbors of one entry, never for the whole table", async () => {
    backend.get.mockResolvedValue({ prev: first, next: third });
    const found = await getSiblings(second);
    expect(backend.get).toHaveBeenCalledTimes(1);
    expect(backend.get).toHaveBeenCalledWith(`/api/furniture/${encodeURIComponent(second.id)}/siblings`);
    expect(found.prev?.id).toBe(first.id);
    expect(found.next?.id).toBe(third.id);
  });

  it("returns an end of the list as null on that side", async () => {
    backend.get.mockResolvedValue({ prev: null, next: second });
    const found = await getSiblings(first);
    expect(found.prev).toBeNull();
    expect(found.next?.id).toBe(second.id);
  });

  it("returns no neighbors when the backend has none to give", async () => {
    backend.get.mockResolvedValue(null);
    expect(await getSiblings(first)).toEqual({ prev: null, next: null });
  });
});

describe("the detail page", () => {
  it("does not load a whole table of its own kind to find its neighbors", () => {
    const source = readFileSync(new URL("../app/components/entity/EntityView.tsx", import.meta.url), "utf8");
    expect(source).not.toMatch(/listEntities\(\s*entity\.kind\s*[,)]/);
    expect(source).toMatch(/getSiblings\(entity\)/);
  });
});
