export const SERVER_ONLY_MESSAGES = [
  "systems",
  "toolsPage",
  "stubs",
  "dish",
  "bondQuests",
  "isletType",
  "relation",
  "biome",
  "changeType",
  "bannerStatus",
  "seo",
  "siteSearch",
  "shareCard",
] as const;

export function clientMessages<T extends Record<string, unknown>>(messages: T): Partial<T> {
  const hidden: ReadonlySet<string> = new Set(SERVER_ONLY_MESSAGES);
  return Object.fromEntries(Object.entries(messages).filter(([name]) => !hidden.has(name))) as Partial<T>;
}
