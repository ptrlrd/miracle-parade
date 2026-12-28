import { createTranslator } from "next-intl";
import { getTranslations } from "next-intl/server";
import { formatterFor, type SiteFormatter } from "./format";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "./locales";
import { messagesFor, ownMessages, hasOwnValue } from "./messages";

type Translate = Awaited<ReturnType<typeof getTranslations<never>>>;

export interface Voice {
  t: Translate;
  locale: Locale;
  format: SiteFormatter;
  list: (names: readonly string[]) => string;
}

export interface Voices {
  say: (...keys: string[]) => Voice;
  owns: (key: string) => boolean;
}

function voice(t: Translate, locale: Locale): Voice {
  const list = new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" });
  return { t, locale, format: formatterFor(locale), list: (names) => list.format(names) };
}

export async function voices(locale: Locale): Promise<Voices> {
  const own = voice((await getTranslations()) as Translate, locale);
  if (locale === DEFAULT_LOCALE) return { say: () => own, owns: () => true };
  const [tree, messages] = await Promise.all([ownMessages(locale), messagesFor(DEFAULT_LOCALE)]);
  const english = voice(
    createTranslator({ locale: HTML_LANG[DEFAULT_LOCALE] as Locale, messages, timeZone: "UTC" }) as unknown as Translate,
    DEFAULT_LOCALE,
  );
  const owns = (key: string) => hasOwnValue(tree, key);
  return { owns, say: (...keys) => (keys.every(owns) ? own : english) };
}
