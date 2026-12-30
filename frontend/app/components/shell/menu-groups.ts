import type { MarkName } from "@/app/components/icons/ArtMark";
import { NAV_SECTIONS, type NavKey } from "@/lib/entity-links";
import { TOOL_LINKS, type ToolLink } from "@/lib/tool-links";
import { isActive } from "./nav";

type ToolKey = ToolLink["key"];

export type MenuEntry = { id: string; href: string; art: MarkName } & (
  | { section: NavKey; tool?: undefined }
  | { tool: ToolKey; section?: undefined }
);

export interface MenuGroup {
  key: "neighbors" | "collect" | "style" | "explore" | "plan" | "players" | "learn" | "updates";
  entries: readonly MenuEntry[];
}

export interface MenuNames {
  tools: Partial<Record<ToolKey, string>>;
  plan: string;
  players: string;
}

function section(key: NavKey): MenuEntry {
  const { href } = NAV_SECTIONS.find((entry) => entry.key === key)!;
  return { id: key, href, art: key, section: key };
}

function tool(key: ToolKey): MenuEntry {
  const { href, art } = TOOL_LINKS.find((entry) => entry.key === key)!;
  return { id: `tool-${key}`, href, art, tool: key };
}

export const MENU_GROUPS: readonly MenuGroup[] = [
  {
    key: "neighbors",
    entries: [section("neighbors"), section("npcs"), section("memos"), tool("gifts"), tool("neighborPlanner")],
  },
  {
    key: "collect",
    entries: [
      section("gallery"),
      tool("catch"),
      tool("catchRecords"),
      section("recipes"),
      section("items"),
      section("currencies"),
      tool("achievements"),
    ],
  },
  {
    key: "style",
    entries: [
      section("furniture"),
      section("furniture-sets"),
      section("vignettes"),
      tool("planner"),
      section("clothing"),
      section("outfit-sets"),
      tool("studio"),
    ],
  },
  {
    key: "explore",
    entries: [
      section("starsea"),
      section("islets"),
      tool("voyage"),
      section("starsea-call"),
      section("shops"),
      section("market"),
      section("beat-boogie"),
    ],
  },
  {
    key: "plan",
    entries: [
      tool("dailies"),
      tool("flowers"),
      tool("greennote"),
      tool("crafting"),
      tool("finder"),
      tool("arbor"),
    ],
  },
  {
    key: "players",
    entries: [tool("blueprints"), tool("friends"), tool("codeBoard"), tool("questions"), tool("discord")],
  },
  { key: "learn", entries: [section("systems"), section("guides"), section("images"), section("tools")] },
  { key: "updates", entries: [section("calendar"), section("news"), tool("codes"), section("changelog")] },
];

const MENU_ENTRIES = MENU_GROUPS.flatMap((group) => group.entries);

export const MENU_COLUMNS: readonly (readonly MenuGroup[])[] = (
  [["neighbors", "learn"], ["collect"], ["style"], ["explore"], ["plan"], ["players", "updates"]] as const
).map((keys) => keys.map((key) => MENU_GROUPS.find((group) => group.key === key)!));

export const PHONE_TOP_ENTRY = MENU_ENTRIES.find((entry) => entry.id === "guides")!;

export const PHONE_GROUPS: readonly MenuGroup[] = MENU_GROUPS.map((group) => ({
  ...group,
  entries: group.entries.filter((entry) => entry !== PHONE_TOP_ENTRY),
}));

export const MENU_TOOL_KEYS = MENU_ENTRIES.flatMap((entry) => (entry.tool ? [entry.tool] : []));

export function activeEntry(pathname: string | null): string | null {
  const [closest] = MENU_ENTRIES.filter((entry) => isActive(pathname, entry.href)).sort(
    (a, b) => b.href.length - a.href.length,
  );
  return closest?.id ?? null;
}
