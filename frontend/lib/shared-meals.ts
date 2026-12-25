export const SHARED_MEALS_HREF = "/guides/neighbor-hangouts#share-a-meal";

const MEAL_GUESTS = {
  manna: "neighbor.11",
  medowlyn: "neighbor.12",
  rebella: "neighbor.1008",
  isaki: "neighbor.1009",
  yunguo: "neighbor.1010",
  dorjelang: "neighbor.1011",
  msafiri: "neighbor.1013",
  harpeno: "neighbor.1017",
  tika: "neighbor.1018",
  heyu: "neighbor.1019",
} as const;

const GUEST_IDS: ReadonlySet<string> = new Set(Object.values(MEAL_GUESTS));

export const comesForMeals = (neighborId: string): boolean => GUEST_IDS.has(neighborId);
