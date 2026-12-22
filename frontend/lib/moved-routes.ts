export const REDEEMABLE_CODES_PATH = "/redeemable-codes";

export const MOVED_ROUTES: readonly (readonly [from: string, to: string])[] = [
  ["/tools/market-board", "/market"],
  ["/blueprints", "/minicorner"],
  ["/tools/questions", "/minicorner/questions"],
  ["/guides/redeem-codes", REDEEMABLE_CODES_PATH],
  ["/guides/neighbor-gift-strategy", "/guides/neighbor-gift-guide"],
  ["/guides/things-the-game-doesnt-tell-you-2", "/guides/things-the-game-doesnt-tell-you"],
  ["/catch-records", "/tools/catch-records"],
];

export const PREFIXED_LOCALES = ["chs", "cht", "fra", "deu", "spa", "por", "rus", "jpn", "kor", "tha", "vie", "ind", "tur", "ita"];

export interface MovedRule {
  source: string;
  destination: string;
  permanent: true;
}

export function movedRules(): MovedRule[] {
  return MOVED_ROUTES.flatMap(([from, to]) => [
    { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: true as const },
    { source: `/eng${from}/:path*`, destination: `${to}/:path*`, permanent: true as const },
    {
      source: `/:locale(${PREFIXED_LOCALES.join("|")})${from}/:path*`,
      destination: `/:locale${to}/:path*`,
      permanent: true as const,
    },
  ]);
}

export function currentPath(path: string): string {
  for (const [from, to] of MOVED_ROUTES) {
    if (path === from || path.startsWith(`${from}/`)) return `${to}${path.slice(from.length)}`;
  }
  return path;
}
