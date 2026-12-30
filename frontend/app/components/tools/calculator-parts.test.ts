import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: () => null, usePathname: () => "/", useRouter: () => ({}) }));

import { shownAmount, stepped, takenAmount, typedAmount, wholeAmount } from "./calculator-parts";

const BOXES = [
  { name: "the season calculator", min: 0, max: 9999, start: 0 },
  { name: "the crafting calculator", min: 1, max: 999, start: 1 },
  { name: "the blueprint checklist", min: 0, max: 40, start: 0 },
];

function box(min: number, max: number, start: number) {
  let value = start;
  let draft: string | null = null;
  const set = (text: string) => {
    draft = typedAmount(text);
    const amount = takenAmount(draft, min, max);
    if (amount !== null) value = amount;
  };
  return {
    paste: set,
    type(text: string) {
      let field = "";
      for (const key of text) {
        field += key;
        set(field);
      }
    },
    leave() {
      draft = null;
    },
    get value() {
      return value;
    },
    get shown() {
      return shownAmount(draft, value, min);
    },
  };
}

describe("what a number box shows", () => {
  it("shows the number itself when nothing is being typed", () => {
    expect(shownAmount(null, 4, 0)).toBe("4");
  });

  it("shows what was typed while it is the number, empty, or still below the least", () => {
    expect(shownAmount("7", 7, 0)).toBe("7");
    expect(shownAmount("", 3, 0)).toBe("");
    expect(shownAmount("1", 12, 5)).toBe("1");
    expect(shownAmount("3.", 3, 0)).toBe("3.");
    expect(shownAmount("-", 3, 0)).toBe("-");
  });

  it("shows the number once it was capped or changed from elsewhere", () => {
    expect(shownAmount("45", 11, 0)).toBe("11");
    expect(shownAmount("12", 0, 0)).toBe("0");
  });
});

describe("the whole number in a piece of text", () => {
  it("is its digits, whatever stands between them", () => {
    expect(wholeAmount("7")).toBe(7);
    expect(wholeAmount(" 12 ")).toBe(12);
    expect(wholeAmount("1,234")).toBe(1234);
    expect(wholeAmount("1 234")).toBe(1234);
    expect(wholeAmount("12,345,678")).toBe(12345678);
    expect(wholeAmount("-5")).toBe(5);
  });

  it("drops what follows a decimal point, and a comma with one or two digits at the end", () => {
    expect(wholeAmount("3.7")).toBe(3);
    expect(wholeAmount("3.")).toBe(3);
    expect(wholeAmount("3.75")).toBe(3);
    expect(wholeAmount("1,234.56")).toBe(1234);
    expect(wholeAmount("3,7")).toBe(3);
    expect(wholeAmount("3,75")).toBe(3);
    expect(wholeAmount("1.234")).toBe(1);
  });

  it("is nothing when there is no digit before the point", () => {
    expect(wholeAmount("")).toBeNull();
    expect(wholeAmount("-")).toBeNull();
    expect(wholeAmount(".5")).toBeNull();
    expect(wholeAmount(",")).toBeNull();
  });

  it("keeps only the characters a number is written with, and not endlessly many", () => {
    expect(typedAmount("12abc")).toBe("12");
    expect(typedAmount("1e5")).toBe("15");
    expect(typedAmount("3.7")).toBe("3.7");
    expect(typedAmount("1".repeat(40))).toHaveLength(12);
  });
});

describe.each(BOXES)("typing and pasting in $name", ({ min, max, start }) => {
  it.each([
    ["7", 7],
    ["3.7", 3],
    ["3,7", 3],
    ["-5", 5],
    ["12abc", 12],
    ["1,234", 1234],
    ["1 234", 1234],
    ["25.9", 25],
  ])("takes %s the same typed key by key and pasted whole", (text, whole) => {
    const typed = box(min, max, start);
    typed.type(text);
    const pasted = box(min, max, start);
    pasted.paste(text);
    const expected = Math.min(max, whole);
    expect(typed.value).toBe(expected);
    expect(pasted.value).toBe(expected);
    typed.leave();
    pasted.leave();
    expect(typed.shown).toBe(String(expected));
    expect(pasted.shown).toBe(String(expected));
  });

  it("never glues the digits after a point onto the number while they are typed", () => {
    const typed = box(min, max, start);
    const seen: number[] = [];
    let field = "";
    for (const key of "3.75") {
      field += key;
      typed.paste(field);
      seen.push(typed.value);
    }
    expect(seen).toEqual([3, 3, 3, 3]);
    expect(typed.shown).toBe("3.75");
  });

  it("keeps the number while the box is empty or holds no digit", () => {
    const typed = box(min, max, Math.min(max, 6));
    typed.paste("");
    expect(typed.value).toBe(Math.min(max, 6));
    expect(typed.shown).toBe("");
    typed.paste("-");
    expect(typed.value).toBe(Math.min(max, 6));
    typed.leave();
    expect(typed.shown).toBe(String(Math.min(max, 6)));
  });

  it("caps at the most", () => {
    const typed = box(min, max, start);
    typed.type(String(max + 1));
    expect(typed.value).toBe(max);
    expect(typed.shown).toBe(String(max));
  });

  it("goes one way only when a step button is pressed over and over", () => {
    let value = start;
    const up: number[] = [];
    for (let press = 0; press < max - start + 5; press += 1) {
      value = stepped(value, 1, min, max) ?? value;
      up.push(value);
    }
    expect(up.at(-1)).toBe(max);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    const down: number[] = [];
    for (let press = 0; press < max - min + 5; press += 1) {
      value = stepped(value, -1, min, max) ?? value;
      down.push(value);
    }
    expect(down.at(-1)).toBe(min);
    expect(down).toEqual([...down].sort((a, b) => b - a));
  });

  it("does nothing at a limit", () => {
    expect(stepped(max, 1, min, max)).toBeNull();
    expect(stepped(min, -1, min, max)).toBeNull();
    expect(stepped(min, 1, min, max)).toBe(min + 1);
    expect(stepped(max, -1, min, max)).toBe(max - 1);
  });
});
