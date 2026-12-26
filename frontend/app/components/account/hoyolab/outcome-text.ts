import { useTranslations } from "next-intl";
import { outcomeWord, type Feature } from "@/lib/hoyolab";

export function useOutcomeText(): (feature: Feature, word: string | null) => string {
  const t = useTranslations("hoyolab.outcome");
  return (feature, word) => {
    const known = outcomeWord(word);
    if (known !== "ok" && known !== "already_done") return t(`other.${known}`);
    return feature === "checkin" ? t(`checkin.${known}`) : t(`code.${known}`);
  };
}
