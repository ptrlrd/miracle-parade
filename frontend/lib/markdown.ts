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

export function tableOfContents(markdown: string): TocEntry[] {
  const out: TocEntry[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const match = /^#{1,2}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const title = match[1].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "");
    out.push({ id: headingId(title), title });
  }
  return out;
}

export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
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
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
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
