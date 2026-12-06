import eng from "@/messages/eng.json";
import jpn from "@/messages/jpn.json";
import type { Locale } from "./locales";

export type Messages = typeof eng;
type Tree = { [key: string]: string | Tree };

function merge(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] =
      typeof value === "object" && typeof current === "object" ? merge(current, value) : value;
  }
  return out;
}

const CATALOGS: Record<Locale, Messages> = {
  eng,
  jpn: merge(eng, jpn) as Messages,
};

export function messagesFor(locale: Locale): Messages {
  return CATALOGS[locale];
}
