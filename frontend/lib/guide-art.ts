import { guideImageSrc } from "./markdown";

export interface GuidePicture {
  src: string;
  alt: string;
}

export interface GuideLink {
  segment: string;
  slug: string;
}

const PICTURE = /!\[([^\]]*)\]\(\s*([^)\s]+)[^)]*\)/g;
const INTERNAL_LINK = /(?<!!)\[[^\]]*\]\(\s*\/([a-z0-9-]+)\/([a-z0-9-]+)(?:[?#][^)\s]*)?\s*\)/g;
const FENCE = /```[\s\S]*?```/g;

export const ART_SEGMENTS = [
  "recipes",
  "gallery",
  "furniture",
  "currencies",
  "items",
  "islets",
  "starsea",
] as const;

export function firstGuidePicture(body: string): GuidePicture | null {
  for (const match of body.replace(FENCE, "").matchAll(PICTURE)) {
    const src = guideImageSrc(match[2]);
    if (src) return { src, alt: match[1].trim() };
  }
  return null;
}

export function guideArtLinks(body: string, limit = 8): GuideLink[] {
  const seen = new Set<string>();
  const found: GuideLink[] = [];
  for (const match of body.replace(FENCE, "").matchAll(INTERNAL_LINK)) {
    const [, segment, slug] = match;
    if (!(ART_SEGMENTS as readonly string[]).includes(segment)) continue;
    const key = `${segment}/${slug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ segment, slug });
    if (found.length === limit) break;
  }
  return found;
}

export function readingMinutes(body: string): number {
  const text = body
    .replace(FENCE, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  const cjk = text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0;
  return Math.max(1, Math.round((words + cjk / 2) / 200));
}
