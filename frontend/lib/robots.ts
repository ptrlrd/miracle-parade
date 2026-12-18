import { DEFAULT_LOCALE, LOCALES } from "@/i18n/locales";

const PRIVATE_PATHS = ["/api/", "/account", "/contribute", "/dev/", "/tools/questions/"];

export const PARAMETER_PATHS = "/*?";
export const PARAMETER_EXCEPTIONS = ["/og/"];
export const SHARE_PICTURE_PATH = "/og/";

export const SHARE_PICTURE_CRAWLERS_TO_KEEP_OUT = [
  "PerplexityBot",
  "Perplexity-User",
  "Reflectionbot",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "Meta-ExternalAgent",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "PetalBot",
  "DataForSeoBot",
];

export function disallowedPaths(): string[] {
  const prefixes = ["", ...LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => `/${locale}`)];
  return prefixes.flatMap((prefix) =>
    PRIVATE_PATHS.filter((path) => !(prefix && path === "/api/")).map((path) => `${prefix}${path}`),
  );
}

export const SEARCH_ENGINE_WITHOUT_TRANSLATIONS = "Googlebot";

export function translatedFolders(): string[] {
  return LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).flatMap((locale) => [
    `/${locale}/`,
    `/${locale}$`,
  ]);
}

type RobotsGroup = { userAgent: string | string[]; allow?: string[]; disallow: string[] };

export function robotsRules(): [RobotsGroup, RobotsGroup, RobotsGroup] {
  const disallow = [...disallowedPaths(), PARAMETER_PATHS];
  return [
    {
      userAgent: "*",
      allow: ["/", ...PARAMETER_EXCEPTIONS],
      disallow,
    },
    {
      userAgent: SHARE_PICTURE_CRAWLERS_TO_KEEP_OUT,
      disallow: [...disallow, SHARE_PICTURE_PATH],
    },
    {
      userAgent: SEARCH_ENGINE_WITHOUT_TRANSLATIONS,
      allow: ["/", ...PARAMETER_EXCEPTIONS],
      disallow: [...PRIVATE_PATHS, ...translatedFolders(), PARAMETER_PATHS],
    },
  ];
}
