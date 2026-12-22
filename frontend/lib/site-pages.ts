import type { MarkName } from "@/app/components/icons/ArtMark";
import { NAV_ITEMS } from "@/app/components/shell/nav";
import eng from "@/messages/eng.json";
import type { SitePage } from "@/lib/site-search";
import { TOOL_LINKS } from "@/lib/tool-links";

type Tree = { [key: string]: unknown };

interface PageSource {
  key: string;
  href: string;
  art: MarkName;
  tool: boolean;
  title: string;
  description?: string;
}

const EXTRA_PAGES: PageSource[] = [
  { key: "about", href: "/about", art: "book", tool: false, title: "about.title" },
  { key: "developers", href: "/developers", art: "code", tool: false, title: "developers.title" },
  { key: "iconIndex", href: "/developers/icons", art: "code", tool: false, title: "iconIndex.title" },
  { key: "contribute", href: "/contribute", art: "sprout", tool: false, title: "shell.phoneContribute" },
  { key: "creatureTrivia", href: "/gallery/trivia", art: "gallery", tool: false, title: "galleryRules.trivia.title" },
  { key: "privacy", href: "/privacy", art: "book", tool: false, title: "privacy.title" },
];

export const SITE_PAGE_SOURCES: PageSource[] = (() => {
  const tools: PageSource[] = TOOL_LINKS.map((tool) => ({
    key: tool.key,
    href: tool.href,
    art: tool.art,
    tool: true,
    title: `toolsPage.items.${tool.key}.title`,
    description: `toolsPage.items.${tool.key}.body`,
  }));
  const taken = new Set(tools.map((tool) => tool.href));
  const sections: PageSource[] = NAV_ITEMS.filter((item) => item.key !== "home" && !taken.has(item.href)).map(
    (item) => ({ key: item.key, href: item.href, art: item.key, tool: false, title: `nav.${item.key}` }),
  );
  return [...tools, ...sections, ...EXTRA_PAGES];
})();

function read(tree: Tree, path: string): string | undefined {
  let node: unknown = tree;
  for (const part of path.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Tree)[part];
  }
  return typeof node === "string" && node.trim() ? node : undefined;
}

function keywordList(tree: Tree, key: string): string[] {
  return (read(tree, `siteSearch.${key}`) ?? "")
    .split(/[,、，;；]/)
    .map((word) => word.trim())
    .filter(Boolean);
}

export function sitePages(messages: Tree, english: Tree = eng): SitePage[] {
  return SITE_PAGE_SOURCES.map((source) => {
    const title = read(messages, source.title) ?? read(english, source.title) ?? source.key;
    const englishTitle = read(english, source.title);
    const description = source.description
      ? (read(messages, source.description) ?? read(english, source.description))
      : undefined;
    return {
      key: source.key,
      href: source.href,
      art: source.art,
      tool: source.tool,
      title,
      ...(description ? { description } : {}),
      names: [...new Set([title, englishTitle ?? title])],
      keywords: [...new Set([...keywordList(messages, source.key), ...keywordList(english, source.key)])],
    };
  });
}
