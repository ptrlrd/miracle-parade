import { ASSETS_URL } from "./site";

const GUIDE_IMAGE = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(?:png|webp|jpg|svg)$/;

export function guideImageSrc(src: string): string | null {
  const prefix = `${ASSETS_URL}/guides/`;
  if (!src.startsWith(prefix)) return null;
  const rest = src.slice(prefix.length);
  if (!GUIDE_IMAGE.test(rest)) return null;
  return src;
}

export function isSafeHref(href: string): boolean {
  return !href.includes("\\");
}

export function isInternalHref(href: string): boolean {
  return isSafeHref(href) && href.startsWith("/") && !href.startsWith("//");
}

export function headingId(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

export interface TocEntry {
  id: string;
  title: string;
}

const FAQ_MARKER = /\s*\{#faq\}\s*$/i;
const ID_MARKER = /\s*\{#([\p{L}\p{N}_-]+)\}\s*$/u;

export function splitIdMarker(text: string): { text: string; id: string | null } {
  const match = ID_MARKER.exec(text);
  if (!match) return { text, id: null };
  return { text: text.slice(0, match.index), id: match[1].toLowerCase() === "faq" ? null : match[1] };
}
const FAQ_TITLES = new Set(["faq", "questions", "frequently asked questions"]);

interface HeadingLine {
  level: number;
  title: string;
  faq: boolean;
  id: string | null;
}

function inlineText(text: string): string {
  return text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "");
}

function headingLine(line: string): HeadingLine | null {
  const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if (!match) return null;
  const level = match[1].length;
  const marked = level === 2 && FAQ_MARKER.test(match[2]);
  const split = splitIdMarker(match[2]);
  const title = inlineText(marked ? match[2].replace(FAQ_MARKER, "") : split.text).trim();
  if (!title) return null;
  return { level, title, id: marked ? null : split.id, faq: marked || (level <= 2 && FAQ_TITLES.has(title.toLowerCase())) };
}

function togglesFence(line: string): boolean {
  return /^\s*(```|~~~)/.test(line);
}

export function splitOpening(markdown: string): { opening: string; rest: string } {
  const lines = markdown.split("\n");
  let fenced = false;
  for (let at = 0; at < lines.length; at += 1) {
    if (togglesFence(lines[at])) fenced = !fenced;
    const heading = fenced ? null : headingLine(lines[at]);
    if (heading && heading.level <= 2) {
      return { opening: lines.slice(0, at).join("\n").trim(), rest: lines.slice(at).join("\n") };
    }
  }
  return { opening: markdown.trim(), rest: "" };
}

export function tableOfContents(markdown: string): TocEntry[] {
  const out: TocEntry[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (togglesFence(line)) fenced = !fenced;
    if (fenced) continue;
    const heading = headingLine(line);
    if (!heading || heading.level > 2) continue;
    out.push({ id: heading.id ?? headingId(heading.title), title: heading.title });
  }
  return out;
}

export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[#>\-*+\s|]+/gm, "")
    .replace(/[*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface MarkdownSection extends TocEntry {
  body: string;
}

export function splitSections(markdown: string): { intro: string; sections: MarkdownSection[] } {
  const intro: string[] = [];
  const sections: (MarkdownSection & { lines: string[] })[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (togglesFence(line)) fenced = !fenced;
    const heading = fenced ? null : tableOfContents(line)[0];
    if (heading) sections.push({ ...heading, body: "", lines: [] });
    else (sections.at(-1)?.lines ?? intro).push(line);
  }
  return {
    intro: intro.join("\n").trim(),
    sections: sections.map(({ lines, ...section }) => ({
      ...section,
      body: lines.join("\n").trim(),
    })),
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface FaqSection extends TocEntry {
  intro: string;
  items: FaqItem[];
}

export interface FaqSplit {
  before: string;
  faq: FaqSection | null;
  after: string;
}

export function splitFaq(markdown: string): FaqSplit {
  const before: string[] = [];
  const intro: string[] = [];
  const after: string[] = [];
  const items: { question: string; lines: string[] }[] = [];
  let found: TocEntry | null = null;
  let closed = false;
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (togglesFence(line)) fenced = !fenced;
    const heading = fenced || closed ? null : headingLine(line);
    if (!found) {
      if (heading?.faq) found = { id: heading.id ?? headingId(heading.title), title: heading.title };
      else before.push(line);
    } else if (closed) {
      after.push(line);
    } else if (heading && heading.level <= 2) {
      closed = true;
      after.push(line);
    } else if (heading?.level === 3) {
      items.push({ question: heading.title, lines: [] });
    } else {
      (items.at(-1)?.lines ?? intro).push(line);
    }
  }
  if (!found) return { before: markdown, faq: null, after: "" };
  return {
    before: before.join("\n").trim(),
    faq: {
      ...found,
      intro: intro.join("\n").trim(),
      items: items
        .map(({ question, lines }) => ({ question, answer: lines.join("\n").trim() }))
        .filter((item) => item.answer),
    },
    after: after.join("\n").trim(),
  };
}

export function faqPageData(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: plainText(item.answer) },
    })),
  };
}

export interface QaSection extends TocEntry {
  intro: string;
  items: FaqItem[];
}

export interface QaSplit {
  before: string;
  sections: QaSection[];
}

export const QA_MIN = 12;

export function splitQa(markdown: string): QaSplit | null {
  const before: string[] = [];
  const sections: (TocEntry & { intro: string[]; items: { question: string; lines: string[] }[] })[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (togglesFence(line)) fenced = !fenced;
    const heading = fenced ? null : headingLine(line);
    if (heading && heading.level <= 2) {
      sections.push({ id: headingId(heading.title), title: heading.title, intro: [], items: [] });
      continue;
    }
    const current = sections.at(-1);
    if (!current) {
      before.push(line);
    } else if (heading?.level === 3) {
      current.items.push({ question: heading.title, lines: [] });
    } else {
      (current.items.at(-1)?.lines ?? current.intro).push(line);
    }
  }
  const total = sections.reduce((sum, section) => sum + section.items.length, 0);
  if (total < QA_MIN) return null;
  return {
    before: before.join("\n").trim(),
    sections: sections.map(({ intro, items, ...entry }) => ({
      ...entry,
      intro: intro.join("\n").trim(),
      items: items
        .map(({ question, lines }) => ({ question, answer: lines.join("\n").trim() }))
        .filter((item) => item.answer),
    })),
  };
}
