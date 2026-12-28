import type { Voice } from "@/i18n/voices";
import { counted } from "@/lib/plural";
import type { Localized } from "@/types/game-data";

export type LineKey = Parameters<Voice["t"]>[0];

export interface LineLink {
  text: Localized;
  href?: string;
}

export interface SaidLine {
  key: LineKey;
  english?: LineKey;
  values?: Readonly<Record<string, string | number | Localized>>;
  links?: Readonly<Record<string, LineLink | readonly LineLink[]>>;
}

export type LeadLine = SaidLine | { text: Localized };

export function isSaid(line: LeadLine): line is SaidLine {
  return "key" in line;
}

export function keyFor(line: SaidLine, voice: Pick<Voice, "locale">): LineKey {
  return voice.locale === "eng" ? (line.english ?? line.key) : line.key;
}

export function severalOf(name: Localized): Localized {
  return name.eng ? { ...name, eng: counted(name.eng) } : name;
}
