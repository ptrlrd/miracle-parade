"use client";

import { useDeferredValue, useState } from "react";
import { Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { buttonClasses, JumpChips, LeafHeading, TextInput, type LeafTone } from "@/app/components/ui";

export interface IndexTable {
  key: string;
  title: string;
  intro: string;
  rows: string;
}

export interface IndexGroup {
  id: string;
  title: string;
  tone: LeafTone;
  tables: IndexTable[];
}

function folded(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

export function DataTableIndex({
  groups,
  words,
}: {
  groups: IndexGroup[];
  words: { sections: string; filter: string; placeholder: string; none: string; clear: string };
}) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const needle = folded(deferred.trim());
  const shown = needle
    ? groups
        .map((group) => ({
          ...group,
          tables: group.tables.filter((table) => folded(`${table.title} ${table.intro} ${group.title}`).includes(needle)),
        }))
        .filter((group) => group.tables.length > 0)
    : groups;

  return (
    <>
      <div className="mt-4 flex flex-col gap-3">
        <label className="relative block max-w-md">
          <span className="sr-only">{words.filter}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" strokeWidth={2.4} />
          <TextInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={words.placeholder}
            className="pl-10"
          />
        </label>
        {shown.length > 0 && (
          <JumpChips
            label={words.sections}
            chips={shown.map((group) => ({ id: group.id, label: group.title, count: group.tables.length }))}
          />
        )}
      </div>
      {shown.length === 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-ctl bg-note px-3.5 py-2.5">
          <p className="text-small font-bold" aria-live="polite">
            {words.none.replace("{query}", deferred.trim())}
          </p>
          <button type="button" onClick={() => setQuery("")} className={buttonClasses({ variant: "secondary" })}>
            {words.clear}
          </button>
        </div>
      ) : (
        shown.map((group) => (
          <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="mt-6 scroll-mt-20">
            <LeafHeading id={`${group.id}-title`} title={group.title} tone={group.tone} variant="article" count={group.tables.length} />
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {group.tables.map((table) => (
                <li key={table.key} className="min-w-0 border-b-2 border-dashed border-line">
                  <Link
                    href={`/data/${table.key}`}
                    className="group/table -mx-1.5 flex flex-col gap-0.5 rounded-ctl px-1.5 py-2 transition-colors duration-150 hover:bg-panel"
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-base leading-tight font-extrabold text-ink group-hover/table:underline">
                        {table.title}
                      </span>
                      <span className="text-fine text-muted tabular-nums">{table.rows}</span>
                    </span>
                    <span className="truncate text-fine text-muted">{table.intro}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
