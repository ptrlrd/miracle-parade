"use client";

import { useState } from "react";
import { TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { matchingPages, type ListedPage } from "@/lib/community";

const SEARCH_FROM = 2;

export function PageList({
  pages,
  words,
}: {
  pages: ListedPage[];
  words: { search: string; noMatches: string };
}) {
  const [query, setQuery] = useState("");
  const shown = matchingPages(pages, query);
  return (
    <>
      {pages.length >= SEARCH_FROM && (
        <TextInput
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={words.search}
          aria-label={words.search}
          maxLength={80}
          className="mt-6 max-w-sm"
        />
      )}
      {shown.length === 0 ? (
        <p role="status" className="mt-6 rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
          {words.noMatches}
        </p>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((page) => (
            <li key={page.id}>
              <article className="panel flex h-full flex-col gap-1.5">
                <h2 className="text-subhead break-words">
                  <Link href={page.href} className="link">
                    {page.name}
                  </Link>
                </h2>
                {page.description && <p className="text-small">{page.description}</p>}
                <p className="mt-auto pt-1 text-fine text-muted">{page.updated}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
