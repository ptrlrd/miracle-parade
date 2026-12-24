export const MAX_CARD_ACTIVITIES = 3;

const FULL = "https://cdn.miracleparade.com/icons/full";
const PAINT_ROLLER = "https://cdn.miracleparade.com/icons/item/paint-roller";

export const CARD_ACTIVITIES = [
  { id: "decorating", icon: `${PAINT_ROLLER}.png`, pickerIcon: `${PAINT_ROLLER}.webp` },
  { id: "blueprints", icon: `${FULL}/2122_Furn_302dabaijian_luoriyuanjimuzu_b.png` },
  { id: "farming", icon: `${FULL}/120040_Item_207CropRes_yibantudou_b.png` },
  { id: "flowerBreeding", icon: `${FULL}/50195_Item_205FlowerRes_baibaihe_b.png` },
  { id: "bugCatching", icon: `${FULL}/44054_Cre_4insect_hubandie_b.png` },
  { id: "fishing", icon: `${FULL}/41022_Cre_3fish_qingzhuyu_b.png` },
  { id: "beachcombing", icon: `${FULL}/30050_Item_299Qita_beike_b.png` },
  { id: "cooking", icon: `${FULL}/2010324_GameplayEntity_Cook_fanqiekaoshubing_b.png` },
  { id: "outfits", icon: `${FULL}/60428_P_dress_903fengnianzhiyoufu_b.png` },
  { id: "photography", icon: `${FULL}/1931_Furn_401bigua_shuoguoyunyunxiangpian_b.png` },
  { id: "visitingFriends", icon: `${FULL}/10222_Item_99Prop_chezhanlupai_new_b.png` },
  { id: "bazaarGames", icon: "https://cdn.miracleparade.com/icons/currency/bazaar-jelly.png" },
] as const;

export type CardActivityId = (typeof CARD_ACTIVITIES)[number]["id"];

export function activityPickerIcon(activity: (typeof CARD_ACTIVITIES)[number]): string | null {
  return "pickerIcon" in activity ? activity.pickerIcon : activity.icon;
}

export function cardActivity(id: string): (typeof CARD_ACTIVITIES)[number] | undefined {
  return CARD_ACTIVITIES.find((activity) => activity.id === id);
}
