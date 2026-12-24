"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import { shortKey } from "@/lib/profit";
import { addMany } from "./cook-list-store";
import type { BrowseCard, FoundFilter } from "./types";

export function CookListAddAll({
  items,
  count,
  ready,
  found,
}: {
  items: readonly BrowseCard[];
  count: number;
  ready: boolean;
  found: FoundFilter;
}) {
  const t = useTranslations("cookList");
  const [note, setNote] = useState<{ items: readonly BrowseCard[]; text: string } | null>(null);
  if (count === 0) return null;
  const label =
    found === "yes" ? t("addAllFound", { count }) : found === "no" ? t("addAllUnfound", { count }) : t("addAll", { count });
  const add = () => {
    const result = addMany(items.map((item) => ({ key: shortKey(item.id), name: item.name })));
    setNote(
      result.added === 0 ? { items, text: t("addedSome", { added: 0, already: result.already }) } : null,
    );
  };
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3">
      {note && note.items === items && (
        <p role="status" className="text-small font-bold text-muted">
          {note.text}
        </p>
      )}
      <Button variant="quiet" size="compact" onClick={add} disabled={!ready}>
        {label}
      </Button>
    </div>
  );
}
