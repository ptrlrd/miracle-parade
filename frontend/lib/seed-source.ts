import type { DataTable } from "@/lib/data-tables";

const SEED_CHESTS = {
  "dwarf dahlia": "hexiaChest",
  stock: "hexiaChest",
  bellflower: "hexiaChest",
  canna: "taffehChest",
  "moss rose": "taffehChest",
  agapanthus: "taffehChest",
  "winter adonis": "snowfallChest",
} as const;
export type SeedChest = (typeof SEED_CHESTS)[keyof typeof SEED_CHESTS];
export type SeedSource = "shop" | "unknown" | SeedChest;

export const CHEST_ZONES: Readonly<Record<SeedChest, string>> = {
  hexiaChest: "/starsea#hexia-h83",
  taffehChest: "/starsea#taffeh-t31",
  snowfallChest: "/starsea#season-of-snowfall-h84",
};

const plain = (name: string | undefined) => (name ?? "").trim().toLowerCase();

export function soldNames(shops: DataTable | null | undefined): ReadonlySet<string> | null {
  if (!shops) return null;
  return new Set(
    shops.sections.flatMap((section) =>
      section.rows.flatMap((row) =>
        typeof row.price === "number" && Array.isArray(row.item) ? row.item.map((item) => plain(item.name.eng)) : [],
      ),
    ),
  );
}

export function seedSource(species: string, seed: string | undefined, sold: ReadonlySet<string> | null): SeedSource {
  if (sold?.has(plain(seed))) return "shop";
  const key = plain(species);
  if (key in SEED_CHESTS) return SEED_CHESTS[key as keyof typeof SEED_CHESTS];
  return sold ? "unknown" : "shop";
}

export function isChest(source: SeedSource): source is SeedChest {
  return source in CHEST_ZONES;
}

export type SeedKind = "shop" | "chest" | "unknown";

export function seedKind(source: SeedSource): SeedKind {
  return isChest(source) ? "chest" : source;
}

export const SEED_SENTENCE = { shop: "soldAsSeed", chest: "seedFromChest", unknown: "seedUnknown" } as const;
