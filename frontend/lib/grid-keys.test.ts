import { describe, expect, it } from "vitest";
import { gridStep } from "./grid-keys";

const from = (at: number, key: string, rtl = false) => gridStep(key, { at, total: 8, columns: 3, rtl });

describe("arrow keys in the clothes grid", () => {
  it("move by one card and by one row", () => {
    expect(from(1, "ArrowRight")).toBe(2);
    expect(from(2, "ArrowRight")).toBe(3);
    expect(from(3, "ArrowLeft")).toBe(2);
    expect(from(1, "ArrowDown")).toBe(4);
    expect(from(4, "ArrowUp")).toBe(1);
  });

  it("stop at the edges and reach a short last row", () => {
    expect(from(0, "ArrowLeft")).toBe(0);
    expect(from(7, "ArrowRight")).toBe(7);
    expect(from(2, "ArrowUp")).toBe(2);
    expect(from(5, "ArrowDown")).toBe(7);
    expect(from(6, "ArrowDown")).toBe(6);
  });

  it("jump with Home and End and leave other keys alone", () => {
    expect(from(4, "Home")).toBe(0);
    expect(from(4, "End")).toBe(7);
    expect(from(4, "Enter")).toBeNull();
    expect(from(4, "Tab")).toBeNull();
    expect(gridStep("ArrowDown", { at: 0, total: 0, columns: 3 })).toBeNull();
  });

  it("mirror left and right in right-to-left text", () => {
    expect(from(4, "ArrowRight", true)).toBe(3);
    expect(from(4, "ArrowLeft", true)).toBe(5);
  });
});
