import { firstSource } from "@/lib/source-names";
import type { Banner, Localized } from "@/types/game-data";

const CALL_BANNER = /^Starsea Call: (.+?) banner\b/;
const KEEPSAKE_FAMILY = /^Neighbor Keepsakes: /;

const plain = (text: string | undefined) => (text ?? "").trim().toLowerCase();

export function skinBanner<T extends Pick<Banner, "name">>(source: Localized | undefined, banners: readonly T[]): T | null {
  const named = plain(CALL_BANNER.exec(source?.eng ?? "")?.[1]);
  return (named && banners.find((banner) => plain(banner.name.eng) === named)) || null;
}

export function shortSkinSource(source: Localized | undefined): Localized {
  return Object.fromEntries(
    Object.entries(source ?? {}).map(([locale, text]) => [locale, firstSource(text ?? "").replace(KEEPSAKE_FAMILY, "")]),
  );
}
