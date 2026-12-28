import eng from "@/messages/eng.json";
import { DEFAULT_LOCALE, type Locale } from "./locales";

export type Messages = typeof eng;
export type MessageTree = { [key: string]: string | MessageTree };

export function mergeMessages(base: MessageTree, over: MessageTree): MessageTree {
  const out: MessageTree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    if (typeof value === "object" && typeof current === "object") {
      out[key] = mergeMessages(current, value);
    } else if (typeof value === typeof current && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

const ENGLISH_ONE = /((?:,\s*plural\s*,|\})\s*)one(?=\s*\{)/g;

export function englishFallback(tree: MessageTree): MessageTree {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      typeof value === "object"
        ? englishFallback(value)
        : /,\s*plural\s*,/.test(value)
          ? value.replace(ENGLISH_ONE, "$1=1")
          : value,
    ]),
  );
}

const catalogs = new Map<Locale, Promise<Messages>>();

async function load(locale: Locale): Promise<Messages> {
  return mergeMessages(englishFallback(eng), await ownMessages(locale)) as Messages;
}

export function messagesFor(locale: Locale): Promise<Messages> {
  if (locale === DEFAULT_LOCALE) return Promise.resolve(eng);
  let catalog = catalogs.get(locale);
  if (!catalog) {
    catalog = load(locale);
    catalogs.set(locale, catalog);
  }
  return catalog;
}

export function hasOwnValue(tree: MessageTree, path: string): boolean {
  let node: string | MessageTree | undefined = tree;
  for (const part of path.split(".")) {
    if (typeof node !== "object" || node === null) return false;
    node = node[part];
  }
  return typeof node === "string" && node !== "";
}

export async function ownMessages(locale: Locale): Promise<MessageTree> {
  try {
    return (await import(`@/messages/${locale}.json`)).default as MessageTree;
  } catch {
    return {};
  }
}

export async function hasOwnMessage(locale: Locale, path: string): Promise<boolean> {
  return locale === DEFAULT_LOCALE || hasOwnValue(await ownMessages(locale), path);
}
