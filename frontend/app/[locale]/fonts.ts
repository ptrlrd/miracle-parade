import {
  Fraunces,
  Noto_Serif,
  Noto_Serif_JP,
  Noto_Serif_KR,
  Noto_Serif_SC,
  Noto_Serif_TC,
  Noto_Serif_Thai,
  Nunito_Sans,
} from "next/font/google";
import type { Locale } from "@/i18n/locales";

export const text = Nunito_Sans({
  variable: "--font-text",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const textExtended = Nunito_Sans({
  variable: "--font-text-ext",
  subsets: ["cyrillic", "cyrillic-ext", "vietnamese"],
  display: "swap",
  preload: false,
});

export const heading = Fraunces({
  variable: "--font-heading",
  subsets: ["latin", "latin-ext", "vietnamese"],
  axes: ["SOFT", "opsz"],
  display: "swap",
});

const serifCyrillic = Noto_Serif({
  variable: "--font-script",
  subsets: ["cyrillic", "cyrillic-ext"],
  display: "swap",
  preload: false,
});

const serifJapanese = Noto_Serif_JP({
  variable: "--font-script",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const serifKorean = Noto_Serif_KR({
  variable: "--font-script",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const serifSimplified = Noto_Serif_SC({
  variable: "--font-script",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const serifTraditional = Noto_Serif_TC({
  variable: "--font-script",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const serifThai = Noto_Serif_Thai({
  variable: "--font-script",
  subsets: ["thai"],
  display: "swap",
  preload: false,
});

const SCRIPT_FACE: Partial<Record<Locale, string>> = {
  rus: serifCyrillic.variable,
  jpn: serifJapanese.variable,
  kor: serifKorean.variable,
  chs: serifSimplified.variable,
  cht: serifTraditional.variable,
  tha: serifThai.variable,
};

const EXTENDED_TEXT: readonly Locale[] = ["rus", "vie"];

export function fontClasses(locale: Locale): string {
  return [
    text.variable,
    heading.variable,
    EXTENDED_TEXT.includes(locale) ? textExtended.variable : "",
    SCRIPT_FACE[locale] ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}
