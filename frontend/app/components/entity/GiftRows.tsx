import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/locales";
import type { GiftMatches } from "@/lib/gift-match";
import { tagName, type TagDictionary } from "@/lib/tags";
import { FactRows } from "./FactRows";
import { SubHeading } from "./sections";

const GIFT_CUTOFF = 4;
const FEELINGS = ["loves", "likes", "dislikes"] as const;

export function GiftRows({ matches, dictionary }: { matches: GiftMatches; dictionary: TagDictionary }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("giftRows");
  return (
    <>
      {FEELINGS.filter((feeling) => matches[feeling].length > 0).map((feeling) => (
        <div key={feeling} className="mt-5 first:mt-0">
          <SubHeading count={matches[feeling].length}>{t(`${feeling}It`)}</SubHeading>
          <FactRows
            cutoff={feeling === "loves" ? Infinity : GIFT_CUTOFF}
            rows={matches[feeling].map(({ neighbor, tags }) => ({
              entity: neighbor,
              facts:
                tags.length > 0 && feeling !== "loves"
                  ? t(`${feeling}Because`, { tags: tags.map((id) => tagName(dictionary, id, locale)).join(", ") })
                  : undefined,
            }))}
          />
        </div>
      ))}
    </>
  );
}
