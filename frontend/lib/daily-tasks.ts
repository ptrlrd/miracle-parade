import { eventPhase, type GameEvent } from "@/lib/game-events";
import { GIFT_PLAN_HREF } from "@/lib/gift-plan";

export const BEFORE_RESET_TASKS = [
  "glenn",
  "anchors",
  "footprints",
  "event",
  "water",
  "neighbors",
  "perks",
  "mors",
  "stardash",
  "bazaar",
  "diy",
  "pass",
] as const;

export const WHENEVER_TASKS = [
  "market",
  "farm",
  "voyage",
  "gather",
  "stars",
  "story",
  "cook",
  "visit",
  "restock",
] as const;

export type BuiltInTask = (typeof BEFORE_RESET_TASKS)[number] | (typeof WHENEVER_TASKS)[number];

export const TASK_PAGES: Partial<Record<BuiltInTask, string>> = {
  glenn: "/shops/glenns-goods",
  anchors: "/shops/loomix-mart#loomix-star-anchor",
  footprints: "#footprints",
  water: "/guides/farming",
  neighbors: GIFT_PLAN_HREF,
  perks: "/guides/daily-reset-time#daily-limits",
  mors: "/neighbors/mors",
  stardash: "#stardash",
  bazaar: "#tasks-mingle",
  diy: "/shops/glenns-goods",
  pass: "/guides/lucasprouts",
  market: "/market",
  farm: "/guides/farming",
  voyage: "/starsea",
  gather: "/guides/tree-sap-bamboo-wood",
  story: "/memos",
  cook: "/recipes#proficiency",
  visit: "/guides/trading-and-gifting",
  restock: "/guides/trading-and-gifting#trading-rack-rules",
};

export const EVENTS_WITH_DAILY_TASKS = [
  { id: "starry-surprise-day", href: "/guides/starry-surprise-day" },
] as const satisfies readonly { id: string; href: string }[];

export type DailyEvent = (typeof EVENTS_WITH_DAILY_TASKS)[number];

export function dailyEventOn(events: readonly GameEvent[], now: number): DailyEvent | null {
  const live = new Set(events.filter((event) => eventPhase(event, now) === "live").map(({ id }) => id));
  return EVENTS_WITH_DAILY_TASKS.find(({ id }) => live.has(id)) ?? null;
}
