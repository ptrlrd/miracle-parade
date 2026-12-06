import type { EntityKind, Recipe } from "@/types/game-data";
import { base, en, known, ref, unknown } from "./_helpers";

function mat(kind: EntityKind, slug: string, qty: number) {
  return { item: ref(kind, slug), qty };
}

function furnitureRecipe(
  slug: string,
  name: string,
  materials: Recipe["materials"],
  unlock: Recipe["unlock"],
  patch = "0.1",
): Recipe {
  return {
    ...base("recipe", `${slug}-recipe`, {
      name: `${name} Recipe`,
      description: `Crafting recipe for the ${name}.`,
      patch,
    }),
    output: ref("furniture", slug),
    outputQty: 1,
    materials,
    unlock,
  };
}

export const recipes: Recipe[] = [
  furnitureRecipe(
    "stargazer-telescope",
    "Stargazer Telescope",
    [mat("forage", "amber-shard", 2), mat("forage", "sea-glass", 3), mat("forage", "driftwood", 4)],
    known(en("Gift from Odette at friendship level 4.")),
  ),
  furnitureRecipe(
    "stargazer-bed",
    "Stargazer Bed",
    [
      mat("forage", "cotton-tuft", 8),
      mat("forage", "driftwood", 6),
      mat("critter", "lullaby-moth", 1),
    ],
    known(en("Sold at the workshop after unlocking Mossy Reach.")),
  ),
  furnitureRecipe(
    "stargazer-lamp",
    "Stargazer Lamp",
    [mat("forage", "glow-mushroom", 3), mat("forage", "soft-clay", 2)],
    known(en("Sold at the workshop from the start.")),
  ),
  furnitureRecipe(
    "cottage-table",
    "Cottage Table",
    [mat("forage", "driftwood", 6), mat("forage", "pine-resin", 2)],
    known(en("Known from the start.")),
  ),
  furnitureRecipe(
    "cottage-chair",
    "Cottage Chair",
    [mat("forage", "driftwood", 3), mat("forage", "pine-resin", 1)],
    known(en("Known from the start.")),
  ),
  furnitureRecipe(
    "cottage-bookshelf",
    "Cottage Bookshelf",
    [
      mat("forage", "driftwood", 8),
      mat("forage", "pine-resin", 3),
      mat("forage", "cotton-tuft", 2),
    ],
    known(en("Gift from Quill at friendship level 2.")),
  ),
  furnitureRecipe(
    "cottage-stove",
    "Cottage Stove",
    [mat("forage", "soft-clay", 6), mat("forage", "amber-shard", 1), mat("crop", "puff-wheat", 4)],
    unknown(),
  ),
  furnitureRecipe(
    "seaside-hammock",
    "Seaside Hammock",
    [mat("forage", "driftwood", 4), mat("forage", "cotton-tuft", 6)],
    known(en("Sold at the workshop after unlocking Pearl Shoal.")),
  ),
  furnitureRecipe(
    "seaside-lantern",
    "Seaside Lantern",
    [
      mat("forage", "sea-glass", 4),
      mat("critter", "ember-firefly", 1),
      mat("forage", "pine-resin", 1),
    ],
    known(en("Found in a message bottle on Pearl Shoal.")),
  ),
  furnitureRecipe(
    "shell-chime",
    "Shell Chime",
    [mat("forage", "sea-glass", 5), mat("forage", "driftwood", 1), mat("forage", "snow-crystal", 1)],
    unknown(),
    "0.2",
  ),
];
