"use client";

import { useTranslations } from "next-intl";
import { useFoundReady, useFoundTally } from "@/app/components/found/found-store";
import { SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";

export function FoundNote({ segment }: { segment: RouteSegment }) {
  const t = useTranslations("home");
  const ready = useFoundReady();
  const count = useFoundTally(SEGMENT_KINDS[segment]);
  if (!ready || count === 0) return null;
  return (
    <>
      <span aria-hidden> · </span>
      {t("foundNote", { count })}
    </>
  );
}
