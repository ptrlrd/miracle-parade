import type { MarkName } from "@/app/components/icons/ArtMark";

export const MAIN_TOOL = { href: "/dailies", key: "dailies", art: "checklist" } as const;
export const OTHER_TOOLS = [
  { href: "/tools/catch-now", key: "catch", art: "fish" },
  { href: "/tools/catch-records", key: "catchRecords", art: "trophy" },
  { href: "/tools/item-finder", key: "finder", art: "finder" },
  { href: "/tools/crafting-calculator", key: "crafting", art: "hammer" },
  { href: "/tools/flower-breeding", key: "flowers", art: "flower" },
  { href: "/tools/gifts", key: "gifts", art: "gift" },
  { href: "/tools/friend-board", key: "friends", art: "friend" },
  { href: "/tools/passport", key: "passport", art: "planet" },
  { href: "/minicorner", key: "blueprints", art: "blueprint" },
  { href: "/tools/code-board", key: "codeBoard", art: "megaphone" },
  { href: "/minicorner/questions", key: "questions", art: "question" },
  { href: "/market", key: "market", art: "market" },
  { href: "/tools/discord-bot", key: "discord", art: "mobai" },
  { href: "/tools/starsea-voyage", key: "voyage", art: "boat" },
  { href: "/tools/neighbor-planner", key: "neighborPlanner", art: "heart" },
  { href: "/starsea-call", key: "calls", art: "wish" },
  { href: "/tools/luca-arbor-planner", key: "arbor", art: "tree" },
  { href: "/vignettes", key: "vignettes", art: "cottage" },
  { href: "/achievements", key: "achievements", art: "medal" },
  { href: "/tools/outfit-studio", key: "studio", art: "mannequin" },
  { href: "/tools/house-planner", key: "planner", art: "cottage" },
  { href: "/calendar", key: "calendar", art: "calendar" },
  { href: "/systems", key: "systems", art: "systems" },
  { href: "/greennote", key: "greennote", art: "sprout" },
  { href: "/redeemable-codes", key: "codes", art: "ticket" },
  { href: "/account", key: "planet", art: "planet" },
] as const satisfies readonly { href: string; key: string; art: MarkName }[];

export const TOOL_LINKS = [MAIN_TOOL, ...OTHER_TOOLS] as const;
export type ToolLink = (typeof TOOL_LINKS)[number];
export type ToolHref = ToolLink["href"];

const byKey = (key: ToolLink["key"]): ToolLink => TOOL_LINKS.find((tool) => tool.key === key)!;

export const HERO_TOOLS = (["dailies", "catch", "gifts", "flowers"] as const).map(byKey);

export const HOME_TOOLS = (["blueprints", "studio", "planner", "friends", "questions", "catchRecords", "discord"] as const).map(
  (key) => ({ ...byKey(key), key }),
);

export const TOOL_GROUPS = [
  { key: "today", tools: ["calendar", "codes", "market"] },
  { key: "reference", tools: ["finder", "vignettes", "achievements", "systems", "greennote"] },
  { key: "plan", tools: ["planner", "studio", "neighborPlanner", "arbor", "voyage", "crafting"] },
  { key: "collect", tools: ["catchRecords", "calls", "planet"] },
  { key: "community", tools: ["friends", "passport", "codeBoard", "questions", "blueprints", "discord"] },
] as const satisfies readonly { key: string; tools: readonly ToolLink["key"][] }[];

export function toolGroup(keys: readonly ToolLink["key"][]): ToolLink[] {
  return keys.map(byKey);
}

export function toolLink(href: string): ToolLink | undefined {
  return TOOL_LINKS.find((tool) => tool.href === href);
}
