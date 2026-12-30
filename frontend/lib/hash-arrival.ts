export const LOOK_EVERY_MS = 50;
export const QUIET_MS = 1000;
export const GIVE_UP_MS = 15_000;
export const HANDS_ON_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

export interface PageView {
  now: number;
  scrollY: number;
  targetTop: number | null;
  picturesLoading: boolean;
}

export interface Landing {
  movedAt: number;
  scrollY: number;
  targetTop: number;
}

export type NextMove = "wait" | "align" | "stop";

export function nextMove(startedAt: number, landing: Landing | null, view: PageView): NextMove {
  if (view.now - startedAt > GIVE_UP_MS) return "stop";
  if (view.targetTop === null) return landing ? "stop" : "wait";
  if (!landing) return "align";
  const targetMoved = Math.abs(view.targetTop - landing.targetTop) > 1;
  const pageScrolled = Math.abs(view.scrollY - landing.scrollY) > 1;
  if (pageScrolled && !targetMoved) return "stop";
  if (!targetMoved && !view.picturesLoading && view.now - landing.movedAt > QUIET_MS) return "stop";
  return "align";
}

let siteLinksFollowed = 0;

export function noteSiteNavigation() {
  siteLinksFollowed += 1;
}

export function cameWithTheDocument(): boolean {
  return siteLinksFollowed === 0;
}
