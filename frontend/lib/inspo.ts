export const INSPO_CARD_PREFIX = "inspo-card-";
export const CRAFT_SECTION_ID = "craft";

export function isInspoCard(entity: { kind: string; slug: string }): boolean {
  return entity.kind === "recipe" && entity.slug.length > INSPO_CARD_PREFIX.length && entity.slug.startsWith(INSPO_CARD_PREFIX);
}

export function inspoCardItemSlug(slug: string): string | null {
  return isInspoCard({ kind: "recipe", slug }) ? slug.slice(INSPO_CARD_PREFIX.length) : null;
}

export function inspoCardPath(slug: string): string | null {
  const item = inspoCardItemSlug(slug);
  return item ? `/furniture/${item}#${CRAFT_SECTION_ID}` : null;
}
