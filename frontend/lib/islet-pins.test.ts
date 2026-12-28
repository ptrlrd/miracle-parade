import { describe, expect, it } from "vitest";
import { badgeRect, footRect, layoutPins, pinRect, type Mark, type MarkSpace } from "./islet-pins";
import { overlapArea, squareAround, type Point } from "./voyage-hit";

const SIDE = 360;
const space: MarkSpace = { width: SIDE, height: SIDE, headRoom: 0, numbered: true, dots: { size: 0, at: [] } };
const mark = (kind: Mark["kind"], id: string, left: number, top: number, rise = 0): Mark => ({ id, kind, foot: { left, top }, rise });
const pin = mark.bind(null, "pin");
const badge = mark.bind(null, "badge");
const clearHeads = (...given: Parameters<typeof layoutPins>) => layoutPins(...given).heads;
const footOf = ({ foot }: Mark): Point => ({ x: foot.left * SIDE, y: foot.top * SIDE });

function placed(marks: readonly Mark[], heads: Map<string, Point>) {
  return marks.map((each) => {
    const [foot, head] = [footOf(each), heads.get(each.id) as Point];
    const center = { x: foot.x + head.x, y: foot.y + head.y };
    return { center, foot, aside: head.x !== 0 || head.y !== 0, rect: each.kind === "pin" ? pinRect(center, true) : badgeRect(center) };
  });
}

function expectClear(marks: readonly Mark[], heads: Map<string, Point>) {
  const all = placed(marks, heads);
  all.forEach(({ rect, aside }, own) => {
    all.forEach((other, at) => {
      if (at > own) expect(overlapArea(rect, other.rect)).toBe(0);
      if (at !== own || aside) expect(overlapArea(rect, footRect(other.foot))).toBe(0);
    });
  });
}

describe("where pins and badges stand", () => {
  it("leaves marks with room on their place, or straight above it on the tilted map", () => {
    const marks = [pin("a", 0.2, 0.5), pin("b", 0.8, 0.5, 32), badge("c", 0.5, 0.2), badge("d", 0.5, 0.8, 22)];
    expect([...clearHeads(marks, space)]).toEqual([
      ["a", { x: 0, y: 0 }],
      ["b", { x: 0, y: -32 }],
      ["c", { x: 0, y: 0 }],
      ["d", { x: 0, y: -22 }],
    ]);
  });

  it.each([0, 32])("uncovers both places when a pin joins beside a shown one (rise %i)", (rise) => {
    const [shown, joining] = [pin("star", 0.3, 0.5, rise), pin("puzzle", 0.3, 0.51, rise)];
    expectClear([shown, joining], clearHeads([shown, joining], space));
  });

  it("does not move a shown pin for one that joins far away", () => {
    const shown = pin("star", 0.2, 0.5);
    expect(clearHeads([shown, pin("puzzle", 0.8, 0.5)], space).get("star")).toEqual({ x: 0, y: 0 });
  });

  it.each([0, 22])("moves a badge off the place of a pin and off the place of another badge (rise %i)", (rise) => {
    const marks = [pin("star", 0.5, 0.5, rise && 32), badge("one", 0.5, 0.53, rise), badge("two", 0.52, 0.56, rise)];
    expectClear(marks, clearHeads(marks, space));
  });

  it("moves a pin off the crop squares around its place", () => {
    const at = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ left: 0.5 + x * 0.025, top: 0.5 + y * 0.025 })));
    const dots = { size: 8, at: at.filter((_, index) => index !== 4) };
    const star = pin("star", 0.5, 0.5);
    const [{ rect }] = placed([star], clearHeads([star], { ...space, dots }));
    for (const { left, top } of dots.at) {
      expect(overlapArea(rect, squareAround({ x: left * SIDE, y: top * SIDE }, dots.size))).toBe(0);
    }
  });

  it.each([0, 32])("separates a crowd of pins and badges (rise %i)", (rise) => {
    const marks = [0.4, 0.6].flatMap((left, at) => [
      pin(`north-${at}`, left, 0.4, rise),
      pin(`south-${at}`, left, 0.6, rise),
      badge(`above-${at}`, left, 0.37, rise),
      badge(`below-${at}`, left, 0.57, rise),
    ]);
    expectClear(marks, clearHeads(marks, space));
  });

  it("keeps pins of the tilted map above their places even when several share one", () => {
    const pins = ["a", "b", "c"].map((id) => pin(id, 0.5, 0.5, 32));
    for (const { y } of clearHeads(pins, space).values()) expect(y).toBeLessThan(-7);
  });

  it("stays inside the map when the place is in a corner", () => {
    const pins = [pin("a", 0.02, 0.02), pin("b", 0.02, 0.02), pin("c", 0.98, 0.98), pin("d", 0.98, 0.98)];
    const heads = clearHeads(pins, space);
    expectClear(pins, heads);
    for (const { center } of placed(pins, heads)) {
      expect(Math.min(center.x, center.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(center.x, center.y)).toBeLessThanOrEqual(SIDE);
    }
  });

  it("gives spots at one place a single stalk, with room for a finger on each pin", () => {
    const marks = [pin("star", 0.5, 0.5, 32), badge("near", 0.5, 0.505, 22), pin("puzzle", 0.505, 0.51, 48)];
    const { heads, stalks } = layoutPins(marks, space);
    expect(stalks.map(({ ids }) => ids)).toEqual([["star", "puzzle"], ["near"]]);
    expect(stalks[0].foot).toEqual({ left: 0.5, top: 0.5 });
    const [star, , puzzle] = placed(marks, heads);
    expect(Math.max(Math.abs(star.center.x - puzzle.center.x), Math.abs(star.center.y - puzzle.center.y))).toBeGreaterThanOrEqual(44);
  });

  it("ends a shared stalk at the spot that stands clear of the crop squares", () => {
    const dots = { size: 8, at: [{ left: 0.5, top: 0.47 }] };
    const { stalks } = layoutPins([pin("star", 0.5, 0.49), pin("puzzle", 0.5, 0.5)], { ...space, dots });
    expect(stalks.map(({ foot }) => foot)).toEqual([{ left: 0.5, top: 0.5 }]);
  });

  it("gives spots farther apart a stalk each", () => {
    const { stalks } = layoutPins([pin("star", 0.5, 0.5), pin("puzzle", 0.5, 0.52)], space);
    expect(stalks.map(({ ids }) => ids)).toEqual([["star"], ["puzzle"]]);
  });

  it("leads a stalk out through the only gap in a ring of crop squares", () => {
    const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x, y })));
    const ring = around.filter(({ x, y }) => (x !== 0 || y !== 0) && !(x === 1 && y === 0));
    const at = ring.map(({ x, y }) => ({ left: 0.5 + x * 0.045, top: 0.5 + y * 0.045 }));
    const { stalks } = layoutPins([pin("star", 0.5, 0.5)], { ...space, dots: { size: 12, at } });
    const [, end] = stalks[0].lines[0];
    expect(end.x).toBeGreaterThan(30);
    expect(Math.abs(end.y)).toBeLessThan(end.x / 4);
  });

  it("leaves badges where they were when a pin joins away from them", () => {
    const badges = [badge("a", 0.3, 0.3, 22), badge("b", 0.32, 0.32, 22), badge("c", 0.34, 0.3, 22)];
    const before = layoutPins(badges, space);
    const after = layoutPins([...badges, pin("puzzle", 0.8, 0.8, 32)], space, before);
    for (const [id, head] of before.heads) expect(after.heads.get(id)).toEqual(head);
  });

  it("keeps a pin at the edge from widening the page", () => {
    const [{ center }] = placed([pin("a", 0.99, 0.5, 32)], clearHeads([pin("a", 0.99, 0.5, 32)], space));
    expect(center.x + 22).toBeLessThanOrEqual(SIDE + 16);
  });
});
