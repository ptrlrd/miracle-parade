const FETCH_TIMEOUT_MS = 4000;
const MAX_BYTES = 1_500_000;
const CACHE_SIZE = 160;
const TRUSTED_HOST = /^https:\/\/(?:cdn\.miracleparade\.com|miracleparade\.com)\//;
const ACCEPTED = /^image\/(?:png|jpeg)$/;

const cache = new Map<string, Promise<string | null>>();

async function download(url: string): Promise<string | null> {
  if (!TRUSTED_HOST.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: "no-store" });
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!response.ok || !ACCEPTED.test(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > MAX_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export function loadPicture(url: string): Promise<string | null> {
  const known = cache.get(url);
  if (known) {
    cache.delete(url);
    cache.set(url, known);
    return known;
  }
  const loading = download(url).then((data) => {
    if (!data) cache.delete(url);
    return data;
  });
  cache.set(url, loading);
  while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return loading;
}

export async function loadPictures(urls: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(urls)];
  const loaded = await Promise.all(unique.map((url) => loadPicture(url)));
  return new Map(unique.flatMap((url, at) => (loaded[at] ? [[url, loaded[at]] as const] : [])));
}
