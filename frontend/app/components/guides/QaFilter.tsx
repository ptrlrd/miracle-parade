"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Button, TextInput } from "@/app/components/ui";

function folded(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

export function QaFilter({
  target,
  total,
  words,
}: {
  target: string;
  total: number;
  words: { label: string; placeholder: string; none: string; clear: string; count: string };
}) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(total);

  function apply(next: string) {
    setQuery(next);
    const root = document.getElementById(target);
    if (!root) return;
    const needle = folded(next.trim());
    let visible = 0;
    for (const section of root.querySelectorAll<HTMLElement>("[data-qa-section]")) {
      let inSection = 0;
      for (const item of section.querySelectorAll<HTMLElement>("[data-qa]")) {
        const hit = !needle || folded(item.dataset.qa ?? "").includes(needle);
        item.hidden = !hit;
        if (hit) inSection += 1;
      }
      section.hidden = inSection === 0 && Boolean(needle);
      visible += inSection;
    }
    setShown(visible);
  }

  return (
    <div className="mt-6 flex max-w-measure flex-col gap-2">
      <label className="relative block">
        <span className="sr-only">{words.label}</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          strokeWidth={2.4}
        />
        <TextInput
          type="search"
          value={query}
          onChange={(event) => apply(event.target.value)}
          placeholder={words.placeholder}
          className="pl-10"
        />
      </label>
      <p aria-live="polite" className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-fine text-muted">
        {query.trim() && shown === 0 ? (
          <>
            <span className="font-bold text-ink">{words.none}</span>
            <Button variant="quiet" size="compact" onClick={() => apply("")}>
              {words.clear}
            </Button>
          </>
        ) : (
          <span>{words.count.replace("{shown}", String(shown)).replace("{total}", String(total))}</span>
        )}
      </p>
    </div>
  );
}
