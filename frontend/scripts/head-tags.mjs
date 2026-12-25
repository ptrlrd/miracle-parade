import { readFileSync } from "node:fs";

const leftOut = JSON.parse(readFileSync(new URL("../lib/left-out-pages.json", import.meta.url), "utf8"));
const NOINDEX = new Set([
  "/images",
  "/developers/icons",
  "/minicorner/questions",
  ...Object.entries(leftOut).flatMap(([section, slugs]) => slugs.map((slug) => `/${section}/${slug}`)),
]);
export const ROBOTS = /<meta name="(robots|googlebot)" content="[^"]+"/g;

const TAGS = {
  title: /<title>[^<]+<\/title>/g,
  description: /<meta name="description" content="[^"]+"/g,
  canonical: /<link rel="canonical" href="[^"]+"/g,
  "og:title": /<meta property="og:title" content="[^"]+"/g,
};

function robotsProblems(path, head, body) {
  if (body.match(ROBOTS)) return ["robots tag in body"];
  if (/^\/[a-z]{3}(\/|$)/.test(path)) return [];
  const found = head.match(ROBOTS) ?? [];
  const wanted = NOINDEX.has(path) ? ['<meta name="robots" content="noindex, follow"'] : [];
  return found.join() === wanted.join() ? [] : [`robots ${found.join() || "missing"}`];
}

export function problems(path, { status, html }) {
  if (status !== 200) return [`status ${status}`];
  const close = html.indexOf("</head>");
  const head = html.slice(0, close);
  const visible = html.slice(close).replace(/<svg[\s\S]*?<\/svg>/g, "");
  const tags = Object.entries(TAGS).flatMap(([name, tag]) => {
    const inHead = head.match(tag)?.length ?? 0;
    const inBody = visible.match(tag)?.length ?? 0;
    return inHead === 1 && inBody === 0 ? [] : [`${name}: ${inHead} in head, ${inBody} in body`];
  });
  return [...tags, ...robotsProblems(path, head, visible)];
}
