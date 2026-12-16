import { shareCard } from "@/lib/share-card/service";
import { readCardPath } from "@/lib/share-card/url";
import { SHARE_IMAGE } from "@/lib/site";

const LONG_CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800";
const SHORT_CACHE = "public, max-age=300, s-maxage=600";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const target = readCardPath((await params).path);
  if (!target) return new Response("Not found", { status: 404 });
  try {
    const card = await shareCard(target.locale, target.href);
    return new Response(card.png, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": card.complete ? LONG_CACHE : SHORT_CACHE,
        "Server-Timing": `render;dur=${card.ms.toFixed(0)}`,
      },
    });
  } catch {
    return new Response(null, {
      status: 302,
      headers: { Location: SHARE_IMAGE, "Cache-Control": SHORT_CACHE },
    });
  }
}
