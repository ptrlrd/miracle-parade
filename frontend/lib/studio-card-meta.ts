import { backendUrl } from "@/lib/backend";
import { STUDIO_CARDS_PATH } from "@/lib/studio-share";

export interface StudioCard {
  url: string;
  width: number;
  height: number;
}

const LOOKUP_TIMEOUT_MS = 2500;

function readCard(raw: unknown): StudioCard | null {
  const card = (raw as { card?: Partial<StudioCard> } | null)?.card;
  if (!card || typeof card.url !== "string" || !/^https:\/\//.test(card.url)) return null;
  const width = typeof card.width === "number" ? card.width : 1200;
  const height = typeof card.height === "number" ? card.height : 630;
  return { url: card.url, width, height };
}

export async function findStudioCard(code: string): Promise<StudioCard | null> {
  const base = backendUrl();
  if (!base) return null;
  try {
    const response = await fetch(`${base}${STUDIO_CARDS_PATH}/${encodeURIComponent(code)}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    return response.ok ? readCard(await response.json()) : null;
  } catch {
    return null;
  }
}
