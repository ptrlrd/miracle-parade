"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import { shownGroupCount, type PairingFlower, type PairingGroup } from "@/lib/breeding-groups";

export interface SentencedPairing {
  key: string;
  a: PairingFlower;
  b: PairingFlower;
  result: PairingFlower;
  sentence: string;
}

export interface SentencedGroup extends Omit<PairingGroup, "rows"> {
  rows: SentencedPairing[];
}

function Name({ flower, strong = false }: { flower: PairingFlower; strong?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${strong ? "font-extrabold" : "font-bold"}`}>
      {flower.icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={flower.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 flex-none object-contain" />
      ) : null}
      <span className="break-words">{flower.label}</span>
    </span>
  );
}

export function FlowerPairGroups({ groups, initial }: { groups: SentencedGroup[]; initial: number }) {
  const t = useTranslations("data");
  const [open, setOpen] = useState(false);
  const shown = open ? groups : groups.slice(0, shownGroupCount(groups, initial));
  const hidden = groups.slice(shown.length).reduce((sum, group) => sum + group.rows.length, 0);

  return (
    <div className="flex flex-col gap-7">
      {shown.map((group) => (
        <section key={group.id} aria-labelledby={group.id} className="flex flex-col gap-2">
          <h3 id={group.id} className="flex items-baseline gap-2 font-display text-headline font-extrabold">
            {group.label}
            <span className="text-small text-muted tabular-nums">{group.rows.length}</span>
          </h3>
          <ul className="divide-y-2 divide-dashed divide-line rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
            {group.rows.map((row) => (
              <li key={row.key} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                <span className="sr-only">{row.sentence}</span>
                <span aria-hidden className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small">
                  <Name flower={row.a} />
                  <span className="flex items-center gap-2">
                    <span className="text-muted">+</span>
                    <Name flower={row.b} />
                  </span>
                </span>
                <span aria-hidden className="flex items-center gap-2 text-small">
                  <span className="text-muted">=</span>
                  <Name flower={row.result} strong />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {hidden > 0 && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t("showMore", { count: hidden })}
          </Button>
        </div>
      )}
    </div>
  );
}
