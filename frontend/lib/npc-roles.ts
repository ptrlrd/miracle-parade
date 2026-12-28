import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import { messagesFor, ownMessages } from "@/i18n/messages";
import { localize } from "@/lib/localize";
import type { Neighbor } from "@/types/game-data";

export const NPC_PLACES = ["planet", "bazaar", "stories"] as const;
export type NpcPlace = (typeof NPC_PLACES)[number];

const HOME_PLANET = /\byour planet\b/i;
const BAZAAR = /\bGalactic Bazaar\b/;
const PLANET_HELPERS: ReadonlySet<string> = new Set(["kookoo"]);

type Npc = Pick<Neighbor, "slug" | "description" | "unlock">;

export function npcPlace(npc: Npc): NpcPlace {
  if (PLANET_HELPERS.has(npc.slug) || HOME_PLANET.test(npc.unlock.value?.eng ?? "")) return "planet";
  return BAZAAR.test(npc.description.eng ?? "") ? "bazaar" : "stories";
}

export function firstSentence(text: string, locale: Locale): string {
  const [first] = new Intl.Segmenter(HTML_LANG[locale], { granularity: "sentence" }).segment(text);
  return first?.segment.trim() ?? "";
}

export async function npcRoles(locale: Locale): Promise<(npc: Npc) => string> {
  const tree = locale === DEFAULT_LOCALE ? await messagesFor(locale) : await ownMessages(locale);
  const written = (tree as { npcRole?: Record<string, string> }).npcRole ?? {};
  return (npc) => written[npc.slug] ?? firstSentence(localize(npc.description, locale), locale);
}
