const PLACE_SEASONS = {
  "snowspring-planet": { season: "season-of-snowfall", name: "detail.seasonOfSnowfall" },
} as const;

export type PlaceSeason = (typeof PLACE_SEASONS)[keyof typeof PLACE_SEASONS];

export function placeSeason(slug: string): PlaceSeason | null {
  return Object.hasOwn(PLACE_SEASONS, slug) ? PLACE_SEASONS[slug as keyof typeof PLACE_SEASONS] : null;
}
