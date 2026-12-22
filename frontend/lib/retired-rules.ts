import { PREFIXED_LOCALES, type MovedRule } from "./moved-routes";
import { DATA_INDEX_HOME, RETIRED_TABLES, retiredRedirect } from "./retired-tables";

export const RETIRED_PAGES: readonly (readonly [from: string, to: string])[] = [
  ["/tools/profit-calculator", "/gallery"],
  ["/tools/trade-board", "/market?view=trading"],
  ["/tools/starsea-call-tracker", "/starsea-call#tracker"],
];

export const RETIRED_SYSTEM_HOMES: Readonly<Record<string, string>> = {
  catching: "/gallery#how-catching-works",
  "omni-gallery": "/gallery#omni-gallery",
  farming: "/greennote",
  flowers: "/tools/flower-breeding",
  cooking: "/recipes",
  crafting: "/tools/crafting-calculator",
  appearance: "/clothing",
  "starsea-call": "/starsea-call",
  "luca-arbor": "/tools/luca-arbor-planner",
  "weather-and-seasons": "/calendar",
  archiboos: "/currencies#archiboos",
  "galactic-bazaar": "/beat-boogie",
};

export function exactMoveRules(from: string, to: string): MovedRule[] {
  return [
    { source: from, destination: to, permanent: true },
    { source: `/eng${from}`, destination: to, permanent: true },
    {
      source: `/:locale(${PREFIXED_LOCALES.join("|")})${from}`,
      destination: `/:locale${to}`,
      permanent: true,
    },
  ];
}

export function retiredRules(): MovedRule[] {
  return [
    ...Object.keys(RETIRED_TABLES).flatMap((key) =>
      exactMoveRules(`/data/${key}`, retiredRedirect(key)),
    ),
    ...RETIRED_PAGES.flatMap(([from, to]) => exactMoveRules(from, to)),
    ...exactMoveRules("/data", DATA_INDEX_HOME),
    ...Object.entries(RETIRED_SYSTEM_HOMES).flatMap(([slug, to]) => exactMoveRules(`/systems/${slug}`, to)),
  ];
}
