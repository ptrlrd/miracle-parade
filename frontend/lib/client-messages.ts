export const SHELL_MESSAGES = [
  "account",
  "askSite",
  "avatar",
  "blueprintSocial",
  "blueprints",
  "browseHour",
  "changes",
  "clothingCategory",
  "common",
  "consent",
  "critterCategory",
  "data",
  "editor",
  "friendBoard",
  "furnitureCategory",
  "galaxy",
  "hairDye",
  "install",
  "itemCategory",
  "kinds",
  "kindsPlural",
  "look",
  "model",
  "nav",
  "notFound",
  "planet",
  "plate",
  "profile",
  "pronouns",
  "recipeType",
  "season",
  "serverError",
  "server",
  "sharePage",
  "shell",
  "site",
  "stars",
  "theme",
  "weather",
  "where",
  "wiki",
] as const;

export function pickMessages<T extends Record<string, unknown>>(
  messages: T,
  names: readonly string[],
): Partial<T> {
  const wanted: ReadonlySet<string> = new Set(names);
  return Object.fromEntries(Object.entries(messages).filter(([name]) => wanted.has(name))) as Partial<T>;
}

export function clientMessages<T extends Record<string, unknown>>(messages: T): Partial<T> {
  return pickMessages(messages, SHELL_MESSAGES);
}
