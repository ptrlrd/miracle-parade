import { describe, expect, it } from "vitest";
import { badgeRect, clearHeads, pinRect, type Pin, type PinSpace } from "./islet-pins";
import { overlapArea, type Point } from "./voyage-hit";

const space: PinSpace = { width: 360, height: 360, headRoom: 0, numbered: true, badges: [] };
const pin = (id: string, left: number, top: number, rise = 0): Pin => ({ id, foot: { left, top }, rise });
const centerOf = ({ foot }: Pin, head: Point) => ({ x: foot.left * 360 + head.x, y: foot.top * 360 + head.y });

function centers(pins: readonly Pin[], heads: Map<string, Point>): Point[] {
  return pins.map((each) => centerOf(each, heads.get(each.id) as Point));
}

function expectClear(points: readonly Point[], badges: readonly Point[] = []) {
  points.forEach((point, at) => {
    for (const other of points.slice(at + 1)) expect(overlapArea(pinRect(point, true), pinRect(other, true))).toBeCloseTo(0);
    for (const badge of badges) expect(overlapArea(pinRect(point, true), badgeRect(badge))).toBeCloseTo(0);
  });
}

describe("where pins stand", () => {
  it("leaves pins with room on their place, or straight above it on the tilted map", () => {
    const pins = [pin("a", 0.2, 0.5), pin("b", 0.8, 0.5, 32)];
    expect([...clearHeads(pins, [], space)]).toEqual([
      ["a", { x: 0, y: -0 }],
      ["b", { x: 0, y: -32 }],
    ]);
  });

  it.each([0, 32])("moves a pin that joins at a shown pin's place aside, and never the shown one (rise %i)", (rise) => {
    const shown = pin("star", 0.3, 0.5, rise);
    const joining = pin("puzzle", 0.3, 0.505, rise);
    const before = clearHeads([shown], [], space).get("star");
    const heads = clearHeads([shown], [joining], space);
    expect(heads.get("star")).toEqual(before);
    expectClear(centers([shown, joining], heads));
  });

  it.each([0, 32])("separates a crowd of pins and keeps them off the badges among them (rise %i)", (rise) => {
    const pins = [0.4, 0.44, 0.6, 0.63].flatMap((left, at) => [
      pin(`one-${at}`, left, 0.4, rise),
      pin(`two-${at}`, left, 0.6, rise),
    ]);
    const badges = [0.42, 0.6].flatMap((left) => [0.35, 0.55].map((top) => ({ x: left * 360, y: top * 360 })));
    expectClear(centers(pins, clearHeads(pins, [], { ...space, badges })), badges);
  });

  it("keeps pins of the tilted map above their places even when several share one", () => {
    const pins = ["a", "b", "c"].map((id) => pin(id, 0.5, 0.5, 32));
    for (const { y } of clearHeads(pins, [], space).values()) expect(y).toBeLessThan(-10);
  });

  it("stays inside the map when the place is in a corner", () => {
    const pins = [pin("a", 0.02, 0.02), pin("b", 0.02, 0.02), pin("c", 0.98, 0.98), pin("d", 0.98, 0.98)];
    const points = centers(pins, clearHeads(pins, [], space));
    expectClear(points);
    for (const { x, y } of points) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(x, y)).toBeLessThanOrEqual(360);
    }
  });
});
