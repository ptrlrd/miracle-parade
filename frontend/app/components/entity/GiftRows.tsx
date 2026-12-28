import { useTranslations } from "next-intl";
import type { Voice } from "@/i18n/voices";
import type { GiftMatches } from "@/lib/gift-match";
import { tagName, type TagDictionary } from "@/lib/tags";
import { FactRows } from "./FactRows";
import { SubHeading } from "./sections";

const GIFT_CUTOFF = 4;
const FEELINGS = ["loves", "likes", "dislikes"] as const;

export function GiftRows({
  matches,
  dictionary,
  reasons,
}: {
  matches: GiftMatches;
  dictionary: TagDictionary;
  reasons: Voice;
}) {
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
                  ? reasons.t(`giftRows.${feeling}Because`, {
                      tags: tags.map((id) => tagName(dictionary, id, reasons.locale)).join(", "),
                    })
                  : undefined,
            }))}
          />
        </div>
      ))}
    </>
  );
}
