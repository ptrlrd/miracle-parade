import { CDN_URL } from "@/lib/site";
import type { IsletChest } from "@/lib/islet-chests";
import type { LandmarkType, SpotType } from "@/types/game-data";

const ICONS = `${CDN_URL}/icons`;
const MAP_ICONS = `${ICONS}/islet-map`;

export const CHEST_ICONS: Record<IsletChest, string> = {
  chest: `${MAP_ICONS}/chest.webp`,
  "rare-chest": `${MAP_ICONS}/chest-rare.webp`,
};

export const SPOT_ICONS: Partial<Record<SpotType, string>> = {
  star: `${MAP_ICONS}/star.webp`,
  chest: CHEST_ICONS.chest,
};

export const LANDMARK_ICONS: Partial<Record<LandmarkType, string>> = {
  waterwheel: `${ICONS}/1592_Furn_603yuanlin_fengjingtingxiliushuiche_b.webp`,
  shells: `${ICONS}/30050_Item_299Qita_beike_b.webp`,
  aquarium: `${ICONS}/1818_Furn_302dabaijian_daxingshengtaiyugang_b.webp`,
  sentinel: `${MAP_ICONS}/sentinel.webp`,
};
