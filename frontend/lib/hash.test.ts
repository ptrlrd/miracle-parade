import { describe, expect, it } from "vitest";
import { hashOf, stepToHash, type PlainClick } from "./hash";

function page(hash = "") {
  const steps: { data: unknown; url: string }[] = [];
  const told: string[] = [];
  const location = { hash };
  return {
    steps,
    told,
    location,
    history: {
      pushState: (data: unknown, _: string, url: string) => {
        steps.push({ data, url });
        location.hash = url;
      },
    },
    dispatchEvent: (event: Event) => told.push(event.type) > 0,
  };
}

function click(over: Partial<PlainClick> = {}) {
  const made = {
    defaultPrevented: false,
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    stopped: 0,
    preventDefault() {
      made.stopped += 1;
    },
    ...over,
  };
  return made;
}

describe("hashOf", () => {
  it("strips the leading hash", () => {
    expect(hashOf("#admin")).toBe("admin");
    expect(hashOf("")).toBe("");
    expect(hashOf("#")).toBe("");
  });
  it("decodes and survives malformed input", () => {
    expect(hashOf("#a%20b")).toBe("a b");
    expect(hashOf("#%E0%A4%A")).toBe("");
  });
});

describe("stepping to a tab", () => {
  it("adds a history step through pushState, which keeps the router's own state on it", () => {
    const here = page();
    const pressed = click();
    expect(stepToHash(pressed, "settings", here)).toBe(true);
    expect(pressed.stopped).toBe(1);
    expect(here.steps).toEqual([{ data: null, url: "#settings" }]);
    expect(here.told).toEqual(["hashchange"]);
  });

  it("adds one step for each tab visited, so Back walks them in order", () => {
    const here = page();
    stepToHash(click(), "settings", here);
    stepToHash(click(), "profile", here);
    expect(here.steps.map((step) => step.url)).toEqual(["#settings", "#profile"]);
  });

  it("adds nothing when the tab is already open", () => {
    const here = page("#settings");
    const pressed = click();
    expect(stepToHash(pressed, "settings", here)).toBe(true);
    expect(pressed.stopped).toBe(1);
    expect(here.steps).toEqual([]);
    expect(here.told).toEqual([]);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }])(
    "leaves a click with %o to the browser",
    (over) => {
      const here = page();
      const pressed = click(over);
      expect(stepToHash(pressed, "settings", here)).toBe(false);
      expect(pressed.stopped).toBe(0);
      expect(here.steps).toEqual([]);
    },
  );
});
