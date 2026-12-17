import type { MarketCardFormat, MarketCardSource } from "./market";

const NEIGHBOR_ICONS = {
  mors: "https://cdn.miracleparade.com/icons/0007Npc_Mors_s.webp",
  manna: "https://cdn.miracleparade.com/icons/0011Npc_Manna_s.webp",
  glenn: "https://cdn.miracleparade.com/icons/0003Npc_Gelian_s.webp",
};

export const SAMPLE_PASSPORT: MarketCardSource = {
  id: "sample",
  kind: "passport",
  name: "Moonbeam",
  server: "america",
  starCode: "USA-MOONBEAM",
  savedAt: "2026-12-01T12:00:00Z",
  utcOffset: 0,
  priceChangeHours: [],
  uid: null,
  favorite: { id: "neighbor.7", name: { eng: "Mors" }, icon: NEIGHBOR_ICONS.mors },
  friends: [
    { id: "neighbor.7", name: { eng: "Mors" }, icon: NEIGHBOR_ICONS.mors },
    { id: "neighbor.11", name: { eng: "Manna" }, icon: NEIGHBOR_ICONS.manna },
    { id: "neighbor.3", name: { eng: "Glenn" }, icon: NEIGHBOR_ICONS.glenn },
  ],
  crops: [],
  shop: [],
};

export const SAMPLE_PASSPORT_STEM = "sample";

export function samplePassportPath(format: MarketCardFormat = "wide"): string {
  return `/og/passport/${SAMPLE_PASSPORT_STEM}${format === "tall" ? "-tall" : ""}.png`;
}

export function readSamplePassportPath(segments: readonly string[]): { format: MarketCardFormat } | null {
  if (segments.length !== 2 || segments[0] !== "passport") return null;
  if (segments[1] === `${SAMPLE_PASSPORT_STEM}.png`) return { format: "wide" };
  if (segments[1] === `${SAMPLE_PASSPORT_STEM}-tall.png`) return { format: "tall" };
  return null;
}
