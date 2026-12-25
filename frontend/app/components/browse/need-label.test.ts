import { describe, expect, it, vi } from "vitest";
import { NO_LABEL, escapeClosesLabel, needLabelReducer, placeNeedLabel, type NeedLabelEvent } from "./need-label";

const after = (...events: NeedLabelEvent[]) => events.reduce(needLabelReducer, NO_LABEL);
const tap = (id: string): NeedLabelEvent[] => [
  { type: "enter", id, pointer: "touch" },
  { type: "press", id, pointer: "touch" },
  { type: "leave", id, pointer: "touch" },
  { type: "focus", id, visible: false },
  { type: "click", id },
];
const hover = (id: string): NeedLabelEvent => ({ type: "enter", id, pointer: "mouse" });
const mouseClick = (id: string): NeedLabelEvent[] => [
  { type: "press", id, pointer: "mouse" },
  { type: "click", id },
];

describe("which ingredient label is open", () => {
  it("opens on a tap and stays after the finger lifts", () => {
    expect(after(...tap("a")).open).toBe("a");
  });

  it("moves to another tapped icon and closes when the same one is tapped again", () => {
    expect(after(...tap("a"), ...tap("b")).open).toBe("b");
    expect(after(...tap("a"), ...tap("a")).open).toBeNull();
    expect(after(...tap("a"), ...tap("a"), ...tap("a")).open).toBe("a");
  });

  it("closes on a tap anywhere else", () => {
    expect(after(...tap("a"), { type: "press", id: null, pointer: "touch" }).open).toBeNull();
  });

  it("follows the mouse, and a click does not close it", () => {
    expect(after(hover("a")).open).toBe("a");
    expect(after(hover("a"), ...mouseClick("a")).open).toBe("a");
    expect(after(hover("a"), { type: "leave", id: "a", pointer: "mouse" }).open).toBeNull();
    expect(after(hover("a"), hover("b"), { type: "leave", id: "a", pointer: "mouse" }).open).toBe("b");
  });

  it("opens on keyboard focus only and closes on blur", () => {
    expect(after({ type: "focus", id: "a", visible: true }).open).toBe("a");
    expect(after({ type: "focus", id: "a", visible: false }).open).toBeNull();
    expect(after({ type: "focus", id: "a", visible: true }, { type: "blur", id: "a" }).open).toBeNull();
    expect(after(hover("b"), { type: "blur", id: "a" }).open).toBe("b");
  });

  it("closes on scroll, except the scroll that brings a keyboard-focused icon into view", () => {
    expect(after(...tap("a"), { type: "scroll" }).open).toBeNull();
    expect(after(hover("a"), { type: "scroll" }).open).toBeNull();
    expect(after({ type: "focus", id: "a", visible: true }, { type: "scroll" }).open).toBe("a");
  });

  it("closes on Escape", () => {
    expect(after({ type: "focus", id: "a", visible: true }, { type: "escape" })).toEqual(NO_LABEL);
  });
});

describe("Escape", () => {
  const press = (key: string) => ({ key, preventDefault: vi.fn(), stopPropagation: vi.fn() });

  it("is kept from the sheet while a label is open and reaches it on the next press", () => {
    const open = after(...tap("a"));
    const first = press("Escape");
    expect(escapeClosesLabel(first, open)).toBe(true);
    expect(first.preventDefault).toHaveBeenCalledOnce();
    expect(first.stopPropagation).toHaveBeenCalledOnce();
    const second = press("Escape");
    expect(escapeClosesLabel(second, needLabelReducer(open, { type: "escape" }))).toBe(false);
    expect(second.preventDefault).not.toHaveBeenCalled();
    expect(second.stopPropagation).not.toHaveBeenCalled();
  });

  it("leaves other keys alone", () => {
    const tab = press("Tab");
    expect(escapeClosesLabel(tab, after(...tap("a")))).toBe(false);
    expect(tab.preventDefault).not.toHaveBeenCalled();
  });
});

describe("where the label goes", () => {
  const list = { left: 100, top: 300, bottom: 344, width: 320 };
  const pictureAt = (left: number) => ({ left, top: 306, bottom: 338, width: 32 });
  const label = { width: 120, height: 28 };

  it("sits 6 px above the picture, centered on it", () => {
    expect(placeNeedLabel({ list, picture: pictureAt(244), label, scrollTop: 0 })).toEqual({
      left: 100,
      top: -28,
      pointer: 60,
      below: false,
    });
  });

  it("stays inside the row with the pointer still on the picture", () => {
    const first = placeNeedLabel({ list, picture: pictureAt(104), label, scrollTop: 0 });
    expect([first.left, first.left + first.pointer]).toEqual([4, 20]);
    const last = placeNeedLabel({ list, picture: pictureAt(380), label, scrollTop: 0 });
    expect([last.left + label.width, last.left + last.pointer]).toEqual([320, 296]);
  });

  it("goes 6 px below when it would leave the top of the scroll area", () => {
    expect(placeNeedLabel({ list, picture: pictureAt(244), label, scrollTop: 270 })).toMatchObject({
      top: 44,
      below: true,
    });
  });
});
