import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { Voices } from "@/i18n/voices";
import { isSaid, keyFor, type LeadLine, type LineLink } from "@/lib/lead-line";
import { inEnglish, localize } from "@/lib/localize";
import { joinList } from "./sections";
import { Spoken } from "./Spoken";
import { spokenValues } from "./write-line";

const bold = (chunks: ReactNode) => <b className="font-extrabold">{chunks}</b>;

function linkNode({ text, href }: LineLink, chunks: ReactNode, locale: Locale): ReactNode {
  const words = localize(text, locale) || chunks;
  return href ? (
    <Link href={href} className="link tap">
      {words}
    </Link>
  ) : (
    words
  );
}

export function sayLine(line: LeadLine, say: Voices["say"], page: Locale): ReactNode {
  if (!isSaid(line)) {
    return <span lang={inEnglish(line.text, page) ? HTML_LANG.eng : undefined}>{localize(line.text, page)}</span>;
  }
  const voice = say(line.key);
  const links = Object.fromEntries(
    Object.entries(line.links ?? {}).map(([name, link]) => [
      name,
      (chunks: ReactNode) =>
        Array.isArray(link)
          ? joinList(voice.locale, (link as readonly LineLink[]).map((each) => linkNode(each, chunks, voice.locale)))
          : linkNode(link as LineLink, chunks, voice.locale),
    ]),
  );
  return <Spoken locale={voice.locale}>{voice.t.rich(keyFor(line, voice), { b: bold, ...spokenValues(line, voice), ...links })}</Spoken>;
}
