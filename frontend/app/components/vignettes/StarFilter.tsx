"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Segmented } from "@/app/components/ui";
import { STAR_LEVELS } from "@/lib/vignettes";

const ALL = "all";

export function StarFilter({ target }: { target: string }) {
  const t = useTranslations("vignettes");
  const [stars, setStars] = useState<string>(ALL);
  useEffect(() => {
    const element = document.getElementById(target);
    if (!element) return;
    if (stars === ALL) delete element.dataset.starsFilter;
    else element.dataset.starsFilter = stars;
  }, [stars, target]);
  return (
    <Segmented
      legend={t("filterStars")}
      options={[
        { value: ALL, label: t("allStars") },
        ...STAR_LEVELS.map((level) => ({ value: String(level), label: t("starsShort", { count: level }) })),
      ]}
      value={stars}
      onChange={setStars}
    />
  );
}
