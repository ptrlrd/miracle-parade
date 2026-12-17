import { readMarketCardPath, readPassportCardPath } from "@/lib/share-card/market";
import { readSamplePassportPath } from "@/lib/share-card/sample";
import { marketCard, passportCard, samplePassportCard, shareCard } from "@/lib/share-card/service";
import { readCardPath } from "@/lib/share-card/url";
import { SHARE_IMAGE } from "@/lib/site";

const LONG_CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800";
const SHORT_CACHE = "public, max-age=300, s-maxage=600";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const segments = (await params).path;
  if (segments[0] === "market") {
    const target = readMarketCardPath(segments);
    return cardResponse(target && (() => marketCard(target.id, target.format)));
  }
  if (segments[0] === "passport") {
    const sample = readSamplePassportPath(segments);
    if (sample) return cardResponse(() => samplePassportCard(sample.format), LONG_CACHE);
    const target = readPassportCardPath(segments);
    return cardResponse(target && (() => passportCard(target.token, target.format)));
  }
  const target = readCardPath(segments);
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

async function cardResponse(render: (() => Promise<ArrayBuffer | null>) | null, cache = SHORT_CACHE) {
  if (!render) return new Response("Not found", { status: 404 });
  try {
    const png = await render();
    if (!png) return new Response("Not found", { status: 404 });
    return new Response(png, {
      headers: { "Content-Type": "image/png", "Cache-Control": cache },
    });
  } catch {
    return new Response("Card unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
