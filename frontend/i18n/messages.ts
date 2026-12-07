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

const catalogs = new Map<Locale, Promise<Messages>>();

async function load(locale: Locale): Promise<Messages> {
  try {
    const own = (await import(`@/messages/${locale}.json`)).default as MessageTree;
    return mergeMessages(eng, own) as Messages;
  } catch {
    return eng;
  }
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
