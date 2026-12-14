import {
  ArrowLeftRight,
  Bot,
  CalendarDays,
  Cog,
  Coins,
  Compass,
  CookingPot,
  Fish,
  Flower2,
  Gift,
  Globe,
  HeartHandshake,
  Hammer,
  Hourglass,
  House,
  LayoutGrid,
  ListChecks,
  Megaphone,
  MessageCircleQuestion,
  PackageSearch,
  Shirt,
  Sparkles,
  Store,
  Table2,
  Ticket,
  TreeDeciduous,
  Trophy,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

export const MAIN_TOOL = { href: "/dailies", key: "dailies", icon: ListChecks } as const;
export const OTHER_TOOLS = [
  { href: "/tools/catch-now", key: "catch", icon: Fish },
  { href: "/tools/catch-records", key: "catchRecords", icon: Trophy },
  { href: "/tools/item-finder", key: "finder", icon: PackageSearch },
  { href: "/tools/profit-calculator", key: "profit", icon: Coins },
  { href: "/tools/crafting-calculator", key: "crafting", icon: Hammer },
  { href: "/tools/flower-breeding", key: "flowers", icon: Flower2 },
  { href: "/tools/gifts", key: "gifts", icon: Gift },
  { href: "/tools/events", key: "events", icon: Hourglass },
  { href: "/tools/friend-board", key: "friends", icon: UserPlus },
  { href: "/blueprints", key: "blueprints", icon: LayoutGrid },
  { href: "/tools/code-board", key: "codeBoard", icon: Megaphone },
  { href: "/tools/trade-board", key: "tradeBoard", icon: ArrowLeftRight },
  { href: "/tools/questions", key: "questions", icon: MessageCircleQuestion },
  { href: "/market", key: "market", icon: Store },
  { href: "/tools/discord-bot", key: "discord", icon: Bot },
  { href: "/tools/starsea-voyage", key: "voyage", icon: Compass },
  { href: "/tools/neighbor-planner", key: "neighborPlanner", icon: HeartHandshake },
  { href: "/tools/starsea-call-tracker", key: "calls", icon: Sparkles },
  { href: "/tools/luca-arbor-planner", key: "arbor", icon: TreeDeciduous },
  { href: "/tools/recipe-finder", key: "recipeFinder", icon: CookingPot },
  { href: "/tools/outfit-studio", key: "studio", icon: Shirt },
  { href: "/tools/house-planner", key: "planner", icon: House },
  { href: "/calendar", key: "calendar", icon: CalendarDays },
  { href: "/data", key: "data", icon: Table2 },
  { href: "/systems", key: "systems", icon: Cog },
  { href: "/guides/redeem-codes", key: "codes", icon: Ticket },
  { href: "/account", key: "planet", icon: Globe },
] as const satisfies readonly { href: string; key: string; icon: LucideIcon }[];

export const TOOL_LINKS = [MAIN_TOOL, ...OTHER_TOOLS] as const;
export type ToolLink = (typeof TOOL_LINKS)[number];
export type ToolHref = ToolLink["href"];

export function toolLink(href: string): ToolLink | undefined {
  return TOOL_LINKS.find((tool) => tool.href === href);
}
