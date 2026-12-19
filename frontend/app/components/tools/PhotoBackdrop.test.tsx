import { beforeEach, describe, expect, it, vi } from "vitest";

const painted: string[] = [];
const effects: { run: () => void; deps: unknown[] }[] = [];

vi.mock("react", () => ({
  useRef: () => ({ current: { getContext: () => ({}) } }),
  useEffect: (run: () => void, deps: unknown[]) => effects.push({ run, deps }),
}));

vi.mock("@/lib/passport-backgrounds", () => ({
  paintBackground: (id: string) => painted.push(id),
}));

import { PhotoBackdrop } from "./PhotoBackdrop";

beforeEach(() => {
  painted.length = 0;
  effects.length = 0;
});

describe("photo backdrop", () => {
  it("repaints only when the background changes", () => {
    PhotoBackdrop({ id: "dawn" });
    PhotoBackdrop({ id: "dawn" });
    PhotoBackdrop({ id: "paper" });
    const [first, again, other] = effects;
    expect(again.deps).toEqual(first.deps);
    expect(other.deps).not.toEqual(first.deps);
    first.run();
    expect(painted).toEqual(["dawn"]);
    other.run();
    expect(painted).toEqual(["dawn", "paper"]);
  });
});
