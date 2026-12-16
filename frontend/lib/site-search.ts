import type { MarkName } from "@/app/components/icons/ArtMark";
import { normalizeQuery } from "@/lib/search-index";

export interface SitePage {
  key: string;
  href: string;
  art: MarkName;
  tool: boolean;
  title: string;
  description?: string;
  names: string[];
  keywords: string[];
}

const TITLE_EXACT = 100;
const TITLE_PREFIX = 80;
const TITLE_WORDS = 60;
const KEYWORD_EXACT = 55;
const TITLE_INSIDE = 50;
const KEYWORD_PREFIX = 45;
const KEYWORD_WORDS = 40;
const KEYWORD_INSIDE = 30;
const MIXED_WORDS = 25;

interface Folded {
  compact: string;
  words: string[];
}

function fold(text: string): Folded {
  const plain = normalizeQuery(text.normalize("NFKC"));
  return {
    compact: plain.replace(/[^\p{L}\p{N}\p{M}]+/gu, ""),
    words: plain.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean),
  };
}

function isSpaceless(text: string): boolean {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(text);
}

function everyWordStarts(query: string[], words: string[]): boolean {
  return query.every((part) => words.some((word) => word.startsWith(part)));
}

function pointsFor(
  texts: Folded[],
  q: Folded,
  spaceless: boolean,
  scale: { exact: number; prefix: number; words: number; inside: number },
): number {
  let best = 0;
  for (const text of texts) {
    if (!text.compact) continue;
    if (text.compact === q.compact) return scale.exact;
    if (text.compact.startsWith(q.compact)) best = Math.max(best, scale.prefix);
    else if (everyWordStarts(q.words, text.words)) best = Math.max(best, scale.words);
    else if (spaceless && text.compact.includes(q.compact)) best = Math.max(best, scale.inside);
  }
  return best;
}

export function sitePageScore(page: SitePage, query: string): number {
  const q = fold(query);
  const spaceless = isSpaceless(q.compact);
  if (q.compact.length < (spaceless ? 1 : 2)) return 0;
  const names = page.names.map(fold);
  const keywords = page.keywords.map(fold);
  const title = pointsFor(names, q, spaceless, {
    exact: TITLE_EXACT,
    prefix: TITLE_PREFIX,
    words: TITLE_WORDS,
    inside: TITLE_INSIDE,
  });
  const keyword = pointsFor(keywords, q, spaceless, {
    exact: KEYWORD_EXACT,
    prefix: KEYWORD_PREFIX,
    words: KEYWORD_WORDS,
    inside: KEYWORD_INSIDE,
  });
  const best = Math.max(title, keyword);
  if (best > 0 || q.words.length < 2) return best;
  const words = [...names, ...keywords].flatMap((text) => text.words);
  return everyWordStarts(q.words, words) ? MIXED_WORDS : 0;
}

export function searchSitePages(pages: readonly SitePage[], query: string, limit: number): SitePage[] {
  return pages
    .map((page, order) => ({ page, order, score: sitePageScore(page, query) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((hit) => hit.page);
}
