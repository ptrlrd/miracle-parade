import { describe, expect, it } from "vitest";
import { hashTargetId, IN_PAGE_LINKS_SCRIPT, isPlainClick, jumpBehavior } from "@/lib/in-page-links";

const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };

describe("in-page links", () => {
  it("handles only plain primary clicks", () => {
    expect(isPlainClick(plain)).toBe(true);
    for (const change of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      expect(isPlainClick({ ...plain, ...change })).toBe(false);
    }
  });

  it("reads the target id from a same-page address only", () => {
    expect(hashTargetId("#how-catching-works")).toBe("how-catching-works");
    expect(hashTargetId("#%E3%81%82")).toBe("あ");
    expect(hashTargetId("#")).toBe("");
    expect(hashTargetId("/gallery#x")).toBeNull();
    expect(hashTargetId("https://example.com/#x")).toBeNull();
    expect(hashTargetId(null)).toBeNull();
    expect(hashTargetId("#%E0%A4%A")).toBeNull();
  });

  it("flies short jumps and cuts long ones", () => {
    expect(jumpBehavior(900, 844, false)).toBe("smooth");
    expect(jumpBehavior(-2000, 844, false)).toBe("smooth");
    expect(jumpBehavior(9000, 844, false)).toBe("instant");
    expect(jumpBehavior(-9000, 844, false)).toBe("instant");
    expect(jumpBehavior(100, 844, true)).toBe("instant");
  });
});

describe("the early link handler", () => {
  function run(href: string | null, init: Record<string, unknown> = {}, ids: Record<string, number> = { "bond-quests": 400 }) {
    let listener: ((event: unknown) => void) | undefined;
    const calls: string[] = [];
    const state = { __NA: true };
    const anchor = { target: "", hasAttribute: () => false, getAttribute: () => href };
    const element = (top: number) => ({
      getBoundingClientRect: () => ({ top }),
      scrollIntoView: (options: { behavior: string }) => calls.push(`scroll:${options.behavior}`),
    });
    const fakeDocument = {
      addEventListener: (_: string, fn: (event: unknown) => void) => (listener = fn),
      getElementById: (id: string) => (id in ids ? element(ids[id]) : null),
      documentElement: element(0),
    };
    const fakeWindow: Record<string, unknown> = {
      innerHeight: 800,
      scrollY: 0,
      scrollTo: () => calls.push("top"),
      dispatchEvent: () => calls.push("hashchange"),
    };
    const fakeHistory = { state, replaceState: (kept: unknown, _: string, url: string) => calls.push(`replace:${kept === state}:${url}`) };
    const fakeLocation = { pathname: "/neighbors/manna", search: "?a=1", hash: "" };
    new Function("document", "window", "history", "location", "matchMedia", "HashChangeEvent", IN_PAGE_LINKS_SCRIPT)(
      fakeDocument,
      fakeWindow,
      fakeHistory,
      fakeLocation,
      () => ({ matches: false }),
      class {},
    );
    let prevented = false;
    listener!({
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      target: { closest: () => anchor },
      preventDefault: () => (prevented = true),
      ...init,
    });
    return { prevented, calls };
  }

  it("scrolls, keeps the router state and never hands the click to the browser", () => {
    const out = run("#bond-quests");
    expect(out.prevented).toBe(true);
    expect(out.calls).toEqual(["scroll:smooth", "replace:true:/neighbors/manna?a=1#bond-quests", "hashchange"]);
  });

  it("cuts a long jump instead of flying", () => {
    expect(run("#bond-quests", {}, { "bond-quests": 9000 }).calls[0]).toBe("scroll:instant");
  });

  it("goes to the top for a bare hash", () => {
    const out = run("#");
    expect(out.prevented).toBe(true);
    expect(out.calls[0]).toBe("top");
  });

  it("leaves other links, unknown targets and modified clicks alone", () => {
    expect(run("/gallery").prevented).toBe(false);
    expect(run("#missing").prevented).toBe(false);
    expect(run("#bond-quests", { ctrlKey: true }).prevented).toBe(false);
    expect(run("#bond-quests", { button: 1 }).prevented).toBe(false);
  });
});
