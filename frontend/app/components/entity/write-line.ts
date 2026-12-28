import type { Locale } from "@/i18n/locales";
import type { Voice, Voices } from "@/i18n/voices";
import { isSaid, keyFor, type LeadLine, type LineLink, type SaidLine } from "@/lib/lead-line";
import { localize } from "@/lib/localize";

export function spokenValues(line: SaidLine, voice: Voice): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(line.values ?? {}).map(([name, value]) => [
      name,
      typeof value === "number" ? voice.format.number(value) : typeof value === "string" ? value : localize(value, voice.locale),
    ]),
  );
}

export function writeLine(line: LeadLine, { say, owns }: Voices, page: Locale): string {
  if (!isSaid(line)) return localize(line.text, page);
  if (!owns(line.key)) return "";
  const voice = say(line.key);
  const words = (link: LineLink, chunks: string) => localize(link.text, voice.locale) || chunks;
  const links = Object.fromEntries(
    Object.entries(line.links ?? {}).map(([name, link]) => [
      name,
      (chunks: string) =>
        Array.isArray(link)
          ? voice.list((link as readonly LineLink[]).map((each) => words(each, chunks)))
          : words(link as LineLink, chunks),
    ]),
  );
  return voice.t.markup(keyFor(line, voice), { b: (chunks: string) => chunks, ...spokenValues(line, voice), ...links });
}
