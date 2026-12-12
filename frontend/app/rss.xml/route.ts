import { connection } from "next/server";
import { getNews, listSiteChanges } from "@/lib/api";
import { localize } from "@/lib/localize";
import { absolute, rssXml, type FeedItem } from "@/lib/rss";

const ITEMS = 50;
const LOCALE = "eng";
const FEED_HEADERS = {
  "Content-Type": "application/rss+xml; charset=utf-8",
  "Cache-Control": "public, max-age=1800, s-maxage=1800",
};

async function feedItems(): Promise<FeedItem[]> {
  const [news, changes] = await Promise.all([getNews(), listSiteChanges()]);
  const fromNews = news.map((item) => ({
    id: `news-${item.id}`,
    title: localize(item.title, LOCALE) || item.officialTitle,
    link: absolute(`/news/${item.id}`),
    date: item.publishedAt ?? item.date,
    description: localize(item.summary, LOCALE),
  }));
  const fromChanges = changes.map((change, at) => {
    const title = localize(change.title, LOCALE);
    return {
      id: `change-${change.date}-${changes.length - at}`,
      title,
      link: absolute(change.href ?? "/changelog"),
      date: change.date,
      description: title,
    };
  });
  return [...fromNews, ...fromChanges]
    .filter(
      (item) =>
        item.title &&
        !Number.isNaN(
          Date.parse(
            item.date.length <= 10 ? `${item.date}T12:00:00Z` : item.date,
          ),
        ),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, ITEMS);
}

export async function GET() {
  await connection();
  return new Response(rssXml(await feedItems()), { headers: FEED_HEADERS });
}
