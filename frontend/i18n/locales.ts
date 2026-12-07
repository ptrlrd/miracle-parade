export const LOCALES = [
  "eng",
  "chs",
  "cht",
  "fra",
  "deu",
  "spa",
  "por",
  "rus",
  "jpn",
  "kor",
  "tha",
  "vie",
  "ind",
  "tur",
  "ita",
] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "eng";

export const HTML_LANG: Record<Locale, string> = {
  eng: "en",
  chs: "zh-Hans",
  cht: "zh-Hant",
  fra: "fr",
  deu: "de",
  spa: "es",
  por: "pt",
  rus: "ru",
  jpn: "ja",
  kor: "ko",
  tha: "th",
  vie: "vi",
  ind: "id",
  tur: "tr",
  ita: "it",
};

export const LOCALE_NAMES: Record<Locale, string> = {
  eng: "English",
  chs: "简体中文",
  cht: "繁體中文",
  fra: "Français",
  deu: "Deutsch",
  spa: "Español",
  por: "Português",
  rus: "Русский",
  jpn: "日本語",
  kor: "한국어",
  tha: "ไทย",
  vie: "Tiếng Việt",
  ind: "Bahasa Indonesia",
  tur: "Türkçe",
  ita: "Italiano",
};

export const OG_LOCALE: Record<Locale, string> = {
  eng: "en_US",
  chs: "zh_CN",
  cht: "zh_TW",
  fra: "fr_FR",
  deu: "de_DE",
  spa: "es_ES",
  por: "pt_BR",
  rus: "ru_RU",
  jpn: "ja_JP",
  kor: "ko_KR",
  tha: "th_TH",
  vie: "vi_VN",
  ind: "id_ID",
  tur: "tr_TR",
  ita: "it_IT",
};

export const PRERENDERED_LOCALES: readonly Locale[] = ["eng", "jpn"];

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}
