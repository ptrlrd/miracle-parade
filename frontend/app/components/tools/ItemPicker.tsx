"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, IconTile, TextInput } from "@/app/components/ui";
import { artSource } from "@/lib/placeholder-art";
import { loadSearchIndex, type IndexEntry, type PreparedEntry } from "@/lib/search-index";
import { pickItems } from "@/lib/trade";

export function ItemPicker({
  label,
  kinds,
  chosen,
  onChoose,
  invalid,
}: {
  label: string;
  kinds?: readonly string[];
  chosen: IndexEntry | null;
  onChoose: (entry: IndexEntry | null) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("tradeBoard");
  const records = useTranslations("catchRecords");
  const locale = useLocale();
  const uid = useId();
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState<PreparedEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    loadSearchIndex(locale)
      .then((entries) => {
        if (current) setIndex(entries);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [locale]);

  const matches = useMemo(
    () => (index && !chosen ? pickItems(index, search, kinds) : []),
    [index, search, kinds, chosen],
  );
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  if (chosen) {
    return (
      <div className={labelClasses}>
        <span>{label}</span>
        <span className="flex min-w-0 items-center gap-2 rounded-ctl border border-line-strong bg-paper p-1.5">
          <IconTile entity={artSource(chosen)} size="sm" className="flex-none" />
          <span className="min-w-0 flex-1 text-small font-extrabold break-words">{chosen.name}</span>
          <Button
            variant="quiet"
            size="sm"
            className="min-h-11 flex-none"
            onClick={() => {
              onChoose(null);
              setSearch("");
            }}
          >
            {records("change")}
          </Button>
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className={labelClasses}>
        {label}
        <TextInput
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={records("creaturePlaceholder")}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-controls={`${uid}-matches`}
        />
      </label>
      <ul id={`${uid}-matches`} className="flex flex-col gap-1">
        {matches.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => onChoose(entry)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-ctl border border-line-strong bg-chip p-1.5 text-left transition-colors duration-150 hover:border-line-strong"
            >
              <IconTile entity={artSource(entry)} size="xs" className="flex-none" />
              <span className="min-w-0 text-small font-bold break-words">{entry.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {failed && (
        <p role="status" className="text-fine text-muted">
          {t("noIndex")}
        </p>
      )}
      {!failed && index && search.trim() && matches.length === 0 && (
        <p role="status" className="text-fine text-muted">
          {t("noMatch")}
        </p>
      )}
    </div>
  );
}
