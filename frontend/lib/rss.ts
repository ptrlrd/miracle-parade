import { SITE_URL } from "@/lib/site";

export interface FeedItem {
  id: string;
  title: string;
  link: string;
  date: string;
  description: string;
}

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const absolute = (href: string) =>
  href.startsWith("http")
    ? href
    : `${SITE_URL}${href.startsWith("/") ? "" : "/"}${href}`;

const rfc822 = (date: string) =>
  new Date(date.length <= 10 ? `${date}T12:00:00Z` : date).toUTCString();

export function rssXml(items: readonly FeedItem[]): string {
  const entries = items
    .map(
      (item) => `    <item>
      <title>${escape(item.title)}</title>
      <link>${escape(item.link)}</link>
      <guid isPermaLink="false">${escape(item.id)}</guid>
      <pubDate>${rfc822(item.date)}</pubDate>
      <description>${escape(item.description)}</description>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Miracle Parade</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <description>New guides, features and Petit Planet news on Miracle Parade, the community wiki for Petit Planet.</description>
    <language>en</language>
${entries}
  </channel>
</rss>
`;
}
