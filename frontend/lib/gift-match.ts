import { carriedTags, tagTarget } from "@/lib/tags";
import type { Clothing, DishSlot, Entity, Furniture, Neighbor, TagId } from "@/types/game-data";

const DISH_TYPE_TAGS: Readonly<Record<string, TagId>> = {
  Stew: "dish:stew",
  Drink: "dish:drink",
  Dessert: "dish:dessert",
  "Grilled Dish": "dish:grilled-dish",
};
const INGREDIENT_TAGS: Readonly<Record<string, TagId>> = {
  fruit: "ingredient:contains-fruit",
  tomato: "ingredient:contains-tomato",
  seafood: "ingredient:contains-seafood",
  shellfish: "ingredient:contains-seafood",
  shrimp: "ingredient:contains-seafood",
  lobster: "ingredient:contains-seafood",
  crab: "ingredient:contains-seafood",
  "sea-urchin": "ingredient:contains-seafood",
};
const STRONGEST_FIRST = ["dish", "furniture", "clothing", "material", "ingredient", "style", "color"];

export function dishTags(type: string | undefined, slots: readonly DishSlot[]): TagId[] {
  const always = slots.flatMap((slot) => {
    const tags = new Set(slot.options.map((option) => INGREDIENT_TAGS[option.classKey ?? ""]));
    const [only] = tags;
    return tags.size === 1 && only ? [only] : [];
  });
  const own = DISH_TYPE_TAGS[type ?? ""];
  return [...new Set([...(own ? [own] : []), ...always])];
}

const LOOK_SLOTS: ReadonlySet<TagId> = new Set(["clothing:hairstyle", "clothing:eyes", "clothing:eyebrows"]);

export function giftTags(piece: Furniture | Clothing): TagId[] {
  if (LOOK_SLOTS.has(piece.slot?.value ?? "")) return [];
  return carriedTags(piece).filter((id) => tagTarget(id, piece.kind)?.segment === piece.kind);
}

export interface GiftMatch {
  neighbor: Neighbor;
  tags: TagId[];
}

export interface GiftMatches {
  loves: GiftMatch[];
  likes: GiftMatch[];
  dislikes: GiftMatch[];
}

const strength = (id: TagId) => {
  const at = STRONGEST_FIRST.indexOf(id.slice(0, id.indexOf(":")));
  return at < 0 ? STRONGEST_FIRST.length : at;
};

export function giftMatches(gift: Pick<Entity, "id">, tags: readonly TagId[], neighbors: readonly Neighbor[]): GiftMatches {
  const found: GiftMatches = { loves: [], likes: [], dislikes: [] };
  const named = (refs: readonly { id: string }[] | undefined) => (refs ?? []).some((ref) => ref.id === gift.id);
  const shared = (own: readonly TagId[] | null | undefined) =>
    tags.filter((tag) => own?.includes(tag)).sort((a, b) => strength(a) - strength(b));
  for (const neighbor of neighbors) {
    const liked = shared(neighbor.likedTags?.value);
    const disliked = shared(neighbor.dislikedTags?.value);
    if (named(neighbor.lovedGifts)) found.loves.push({ neighbor, tags: [] });
    else if (named(neighbor.dislikedGifts)) found.dislikes.push({ neighbor, tags: disliked });
    else if (named(neighbor.likedGifts)) found.likes.push({ neighbor, tags: liked });
    else if (liked.length > 0 && disliked.length === 0) found.likes.push({ neighbor, tags: liked });
    else if (disliked.length > 0 && liked.length === 0) found.dislikes.push({ neighbor, tags: disliked });
  }
  const ordered = (list: GiftMatch[]) =>
    list.sort(
      (a, b) =>
        (a.tags[0] ? strength(a.tags[0]) : -1) - (b.tags[0] ? strength(b.tags[0]) : -1) ||
        a.neighbor.catalogNo - b.neighbor.catalogNo,
    );
  return { loves: ordered(found.loves), likes: ordered(found.likes), dislikes: ordered(found.dislikes) };
}
