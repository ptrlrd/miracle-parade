import { getLocale } from "next-intl/server";
import { SectionBlock } from "@/app/components/data/SectionBlock";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { leadWith, loadTable } from "@/lib/data-blocks";

export async function StarDashLadder() {
  const locale = (await getLocale()) as Locale;
  const table = await loadTable("ranks-and-collectibles", locale, ["stardash-delivery-skill"]);
  const section = table?.sections[0];
  if (!section) return null;
  return (
    <SectionBlock
      section={{ ...section, ...leadWith(section, "title") }}
      lang={HTML_LANG[locale]}
      tone="action"
      id="stardash"
      className="scroll-mt-20 border-t-2 border-line pt-5"
    />
  );
}
