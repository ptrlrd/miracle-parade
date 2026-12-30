import { afterEach, describe, expect, it, vi } from "vitest";
import { shownElementById } from "@/lib/hash";
import { GIVE_UP_MS, LOOK_EVERY_MS, nextMove, QUIET_MS, type Landing } from "@/lib/hash-arrival";

interface Moment {
  targetTop?: number | null;
  picturesLoading?: boolean;
  visitorScrollsTo?: number;
}

function visit(page: (at: number) => Moment, forMs = GIVE_UP_MS + 1000) {
  let landing: Landing | null = null;
  let scrollY = 9000;
  for (let now = 0; now <= forMs; now += LOOK_EVERY_MS) {
    const { targetTop = null, picturesLoading = false, visitorScrollsTo } = page(now);
    if (visitorScrollsTo !== undefined) scrollY = visitorScrollsTo;
    const move = nextMove(0, landing, { now, scrollY, targetTop, picturesLoading });
    if (move === "stop") return { scrollY, stoppedAt: now };
    if (move === "wait" || targetTop === null) continue;
    scrollY = targetTop;
    const moved: boolean = !landing || Math.abs(landing.targetTop - targetTop) > 1;
    landing = { movedAt: moved || !landing ? now : landing.movedAt, scrollY, targetTop };
  }
  return { scrollY, stoppedAt: null };
}

describe("arriving at a section of another page", () => {
  it("waits for a section that is not there while the page loads", () => {
    const { scrollY } = visit((at) => ({ targetTop: at < 2500 ? null : 4200 }));
    expect(scrollY).toBe(4200);
  });

  it("follows the section while pictures above it change the height of the page", () => {
    const { scrollY, stoppedAt } = visit((at) => ({
      targetTop: at < 3000 ? 4200 : at < 6000 ? 3900 : 3600,
      picturesLoading: at < 6000,
    }));
    expect(scrollY).toBe(3600);
    expect(stoppedAt).toBeGreaterThanOrEqual(6000 + QUIET_MS);
    expect(stoppedAt).toBeLessThan(6000 + 2 * QUIET_MS);
  });

  it("lets go as soon as the visitor scrolls away", () => {
    const { scrollY, stoppedAt } = visit((at) => ({
      targetTop: at < 2000 ? 4200 : 3000,
      picturesLoading: true,
      visitorScrollsTo: at === 1000 ? 5000 : undefined,
    }));
    expect(scrollY).toBe(5000);
    expect(stoppedAt).toBe(1000);
  });

  it("gives up on a section that never comes and on pictures that never finish", () => {
    expect(visit(() => ({}))).toEqual({ scrollY: 9000, stoppedAt: GIVE_UP_MS + LOOK_EVERY_MS });
    expect(visit(() => ({ targetTop: 700, picturesLoading: true })).stoppedAt).toBe(GIVE_UP_MS + LOOK_EVERY_MS);
  });

  it("lets go when the section leaves the page", () => {
    expect(visit((at) => ({ targetTop: at < 500 ? 700 : null })).stoppedAt).toBe(500);
  });
});

describe("a section id that a kept, hidden page uses too", () => {
  afterEach(() => vi.unstubAllGlobals());
  const element = (name: string, shown: boolean) => ({ name, getClientRects: () => (shown ? [{}] : []) });

  function find(elements: ReturnType<typeof element>[]) {
    vi.stubGlobal("CSS", { escape: (value: string) => value });
    vi.stubGlobal("document", { getElementById: () => elements[0] ?? null, querySelectorAll: () => elements });
    return shownElementById("map") as unknown as { name: string } | null;
  }

  it("goes to the one on the page in view", () => {
    expect(find([element("hidden page", false), element("page in view", true)])?.name).toBe("page in view");
    expect(find([element("page in view", true), element("hidden page", false)])?.name).toBe("page in view");
  });

  it("still finds a section that is only hidden, and none when there is none", () => {
    expect(find([element("folded", false)])?.name).toBe("folded");
    expect(find([])).toBeNull();
  });
});
