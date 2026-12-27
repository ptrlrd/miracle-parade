import { cacheLife, cacheTag } from "next/cache";
import { BACKEND_TAG } from "@/lib/backend";
import { PICTURE_HEADER_BYTES, pictureSize, type PictureSize } from "@/lib/picture-size";
import type { ShareImage } from "@/lib/seo";
import { withSetIcon } from "@/lib/set-art";
import { isTrustedPictureUrl } from "@/lib/share-card/hosts";
import { fullIcon } from "@/lib/site";
import type { Entity } from "@/types/game-data";

const MEASURE_TIMEOUT_MS = 2500;
const SHAREABLE = /^https:\/\/[^?#]+\.(?:png|jpe?g|webp)(?:\?[^#]*)?$/i;
const SMALL_CURRENCY = /^(.*\/icons\/currency\/[^/]+)\.webp$/;

export function sharePictureUrls(icon: string | undefined): string[] {
  if (!icon) return [];
  const plain = icon.split("?")[0];
  const currency = SMALL_CURRENCY.exec(plain);
  const urls = [fullIcon(plain), currency ? `${currency[1]}.png` : null, icon];
  return [...new Set(urls)].filter(
    (url): url is string => url !== null && SHAREABLE.test(url) && isTrustedPictureUrl(url),
  );
}

type Measured = { state: "found"; size: PictureSize | null } | { state: "missing" } | { state: "unreachable" };

async function firstBytes(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = body.getReader();
  const header = new Uint8Array(PICTURE_HEADER_BYTES);
  let filled = 0;
  while (filled < header.length) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, header.length - filled);
    header.set(part, filled);
    filled += part.length;
  }
  void reader.cancel().catch(() => undefined);
  return header.subarray(0, filled);
}

async function measure(url: string): Promise<Measured> {
  try {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${PICTURE_HEADER_BYTES - 1}` },
      redirect: "error",
      signal: AbortSignal.timeout(MEASURE_TIMEOUT_MS),
    });
    if (response.status === 404 || response.status === 410) return { state: "missing" };
    if (!response.ok || !response.body) return { state: "unreachable" };
    return { state: "found", size: pictureSize(await firstBytes(response.body)) };
  } catch {
    return { state: "unreachable" };
  }
}

async function measured(url: string): Promise<Measured> {
  "use cache";
  cacheTag(BACKEND_TAG);
  const result = await measure(url);
  if (result.state === "found") cacheLife("days");
  else cacheLife({ stale: 300, revalidate: 60, expire: 300 });
  return result;
}

export async function entityShareImages(entity: Entity, name: string): Promise<ShareImage[] | undefined> {
  const { icon } = await withSetIcon(entity);
  for (const url of sharePictureUrls(icon)) {
    const result = await measured(url);
    if (result.state === "missing") continue;
    return [{ url, ...(result.state === "found" ? result.size : null), alt: name }];
  }
  return undefined;
}
