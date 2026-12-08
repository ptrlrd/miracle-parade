export const COMMUNITY_ROOT = "/wiki";
export const COMMUNITY_SECTIONS_FILE = "/community-sections.json";
export const SECTION_NAME_MIN = 2;
export const SECTION_NAME_MAX = 40;

export interface CommunitySection {
  slug: string;
  name: string;
  count: number;
}

export function tidySectionName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function sectionSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[^\p{ASCII}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isSectionName(name: string): boolean {
  const tidy = tidySectionName(name);
  return (
    tidy.length >= SECTION_NAME_MIN && tidy.length <= SECTION_NAME_MAX && sectionSlug(tidy) !== ""
  );
}

export function communitySectionHref(slug: string): string {
  return `${COMMUNITY_ROOT}/${encodeURIComponent(slug)}`;
}

export function communityPageHref(section: string, slug: string): string {
  return `${communitySectionHref(section)}/${encodeURIComponent(slug)}`;
}

export function sectionNamed(
  sections: readonly CommunitySection[],
  name: string,
): CommunitySection | undefined {
  const slug = sectionSlug(name);
  return slug ? sections.find((section) => section.slug === slug) : undefined;
}

export function readCommunitySections(value: unknown): CommunitySection[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (section): section is CommunitySection =>
      typeof section === "object" &&
      section !== null &&
      typeof (section as CommunitySection).slug === "string" &&
      (section as CommunitySection).slug !== "" &&
      typeof (section as CommunitySection).name === "string" &&
      typeof (section as CommunitySection).count === "number",
  );
}

export function sectionSlugsIn(indexed: readonly string[]): string[] {
  return [...new Set(indexed.map((entry) => entry.split("/")[0]).filter(Boolean))];
}

export interface ListedPage {
  id: string;
  href: string;
  name: string;
  description: string;
  updated: string;
}

function searchable(text: string): string {
  return text.normalize("NFKD").toLowerCase().trim().replace(/\s+/g, " ");
}

export function matchingPages<T extends { name: string; description: string }>(
  pages: readonly T[],
  query: string,
): T[] {
  const wanted = searchable(query);
  if (!wanted) return [...pages];
  return pages.filter(
    (page) =>
      searchable(page.name).includes(wanted) || searchable(page.description).includes(wanted),
  );
}
