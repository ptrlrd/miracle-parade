"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Trophy } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { RECORDS_PATH } from "@/lib/catch-records";
import { editorApi, type CatchEntry } from "@/lib/editor-api";

export function BiggestCatch({ creature }: { creature: string }) {
  const t = useTranslations("catchRecords");
  const format = useSiteFormatter();
  const [best, setBest] = useState<{ creature: string; record: CatchEntry } | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .creatureCatches(creature)
      .then((found) => {
        if (current && found.records.length > 0) setBest({ creature, record: found.records[0] });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [creature]);

  if (!best || best.creature !== creature) return null;
  const size = format.number(best.record.sizeCm, { maximumFractionDigits: 2 });
  return (
    <p className="mt-2 text-small">
      <Link href={RECORDS_PATH} className="link inline-flex min-h-9 items-center gap-1.5">
        <Trophy aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
        {best.record.name
          ? t("biggestBy", { size, name: best.record.name })
          : t("biggest", { size })}
      </Link>
    </p>
  );
}
