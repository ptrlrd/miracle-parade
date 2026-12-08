"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TextInput, chipClasses } from "@/app/components/ui";
import { normalizeQuery } from "@/lib/search-index";
import { PUBLIC_API_URL } from "@/lib/site";
import { ENTITY_KINDS, type EntityKind } from "@/types/game-data";

interface IconEntry {
  id: string;
  group: string;
  name: string;
  url: string;
  full?: string;
}

type Load = { status: "loading" } | { status: "failed" } | { status: "ready"; icons: IconEntry[] };

const PAGE = 120;
const ALL = "all";
const EXTRA_GROUPS = ["currency", "ui"] as const;

function isKind(group: string): group is EntityKind {
  return (ENTITY_KINDS as readonly string[]).includes(group);
}

function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link min-h-8 text-fine font-extrabold"
      onClick={() => {
        void navigator.clipboard
          .writeText(value)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          })
          .catch(() => window.prompt(label, value));
      }}
    >
      {copied ? done : label}
    </button>
  );
}

export function IconBrowser() {
  const t = useTranslations();
  const locale = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [group, setGroup] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    fetch(`${PUBLIC_API_URL}/v1/icons?lang=${encodeURIComponent(locale)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("failed"))))
      .then((icons: IconEntry[]) => {
        if (live) setLoad({ status: "ready", icons });
      })
      .catch(() => {
        if (live) setLoad({ status: "failed" });
      });
    return () => {
      live = false;
    };
  }, [locale]);

  const icons = load.status === "ready" ? load.icons : null;
  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const icon of icons ?? []) counts.set(icon.group, (counts.get(icon.group) ?? 0) + 1);
    return [...counts].map(([key, count]) => ({ key, count }));
  }, [icons]);
  const matches = useMemo(() => {
    const wanted = normalizeQuery(query);
    return (icons ?? []).filter(
      (icon) =>
        (group === ALL || icon.group === group) &&
        (!wanted || normalizeQuery(icon.name).includes(wanted) || icon.url.toLowerCase().includes(wanted)),
    );
  }, [icons, group, query]);

  const groupLabel = (key: string) =>
    isKind(key)
      ? t(`kindsPlural.${key}`)
      : (EXTRA_GROUPS as readonly string[]).includes(key)
        ? t(`iconIndex.groups.${key as (typeof EXTRA_GROUPS)[number]}`)
        : key;

  if (load.status === "loading") return <p className="text-muted">{t("iconIndex.loading")}</p>;
  if (load.status === "failed") return <p className="font-bold">{t("iconIndex.failed")}</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={group === ALL}
          className={chipClasses({ pressed: group === ALL, roomy: true })}
          onClick={() => {
            setGroup(ALL);
            setShown(PAGE);
          }}
        >
          {t("iconIndex.all")} · {load.icons.length}
        </button>
        {groups.map(({ key, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={group === key}
            className={chipClasses({ pressed: group === key, roomy: true })}
            onClick={() => {
              setGroup(key);
              setShown(PAGE);
            }}
          >
            {groupLabel(key)} · {count}
          </button>
        ))}
      </div>
      <label className="flex max-w-[28rem] flex-col gap-1 text-small font-extrabold">
        {t("iconIndex.search")}
        <TextInput
          type="search"
          value={query}
          maxLength={60}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PAGE);
          }}
        />
      </label>
      <p className="text-small text-muted" aria-live="polite">
        {t("iconIndex.count", { count: matches.length })}
      </p>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {matches.slice(0, shown).map((icon) => (
          <li key={icon.id} className="panel flex min-w-0 flex-col items-center gap-1.5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={icon.url}
              alt=""
              width={100}
              height={100}
              loading="lazy"
              decoding="async"
              className="size-16 object-contain"
            />
            <span className="w-full text-small font-bold break-words">{icon.name}</span>
            <span className="flex flex-wrap justify-center gap-x-3">
              <CopyButton value={icon.url} label={t("iconIndex.copy")} done={t("iconIndex.copied")} />
              {icon.full && (
                <CopyButton value={icon.full} label={t("iconIndex.copyFull")} done={t("iconIndex.copied")} />
              )}
            </span>
          </li>
        ))}
      </ul>
      {matches.length > shown && (
        <button
          type="button"
          className={chipClasses({ roomy: true }) + " self-start"}
          onClick={() => setShown(shown + PAGE * 2)}
        >
          {t("iconIndex.more", { count: matches.length - shown })}
        </button>
      )}
    </div>
  );
}
