"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { ChevronDown } from "lucide-react";
import { Button, IconTile, LeafHeading, Segmented, TextInput, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import {
  RECORDS_PATH,
  checkSize,
  findOwn,
  matchCreatures,
  nameChoice,
  type RecordCreature,
  type SizeRange,
} from "@/lib/catch-records";
import { cn } from "@/lib/cn";
import {
  ApiError,
  editorApi,
  signInHref,
  type CatchEntry,
  type CreatureCatches,
  type OwnCatch,
  type TopCatch,
} from "@/lib/editor-api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { PACIFIC_ZONE } from "@/lib/pacific";
import { CRITTER_CATEGORIES, type CritterCategory } from "@/types/game-data";

type Filter = "all" | CritterCategory;

interface Loaded {
  filter: Filter;
  stamp: number;
  records: TopCatch[] | null;
}

function useSize(): (size: number) => string {
  const format = useSiteFormatter();
  return (size) => format.number(size, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function useDay(): (instant: string) => string {
  const format = useSiteFormatter();
  return (instant) =>
    format.dateTime(new Date(instant), {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: PACIFIC_ZONE,
    });
}

function SubmitForm({
  creatures,
  mine,
  onSaved,
}: {
  creatures: RecordCreature[];
  mine: readonly OwnCatch[];
  onSaved: () => void;
}) {
  const t = useTranslations("catchRecords");
  const fb = useTranslations("friendBoard");
  const size = useSize();
  const uid = useId();
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<RecordCreature | null>(null);
  const [range, setRange] = useState<{ id: string; range: SizeRange | null } | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const matches = useMemo(
    () => (chosen ? [] : matchCreatures(creatures, search)),
    [creatures, search, chosen],
  );
  const chosenId = chosen?.id ?? null;
  const name = nameChoice(picked, chosenId ? findOwn(mine, chosenId) : null);
  const known = range && range.id === chosenId ? range.range : null;

  useEffect(() => {
    if (!chosenId) return;
    let current = true;
    editorApi
      .creatureCatches(chosenId)
      .then((found) => {
        if (current) setRange({ id: chosenId, range: found.range });
      })
      .catch(() => {
        if (current) setRange({ id: chosenId, range: null });
      });
    return () => {
      current = false;
    };
  }, [chosenId]);

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 422) return error.message || t("errors.refused");
    return fb("errors.failed");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!chosen) {
      setNotice({ tone: "error", text: t("errors.creature") });
      return;
    }
    const check = checkSize(text, known);
    if (!check.ok) {
      const bound = known ? size(check.error === "tooBig" ? known.max : known.min) : "";
      setNotice({ tone: "error", text: t(`errors.${check.error}`, { size: bound }) });
      return;
    }
    setBusy(true);
    try {
      const saved = await editorApi.saveCatch({ creature: chosen.id, sizeCm: check.size, ...name.sent });
      setNotice({
        tone: "done",
        text: saved.improved
          ? t("saved", { name: chosen.name, size: size(saved.record.sizeCm) })
          : t("kept", { name: chosen.name, size: size(saved.record.sizeCm) }),
      });
      setText("");
      setPicked(null);
      onSaved();
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          {chosen ? (
            <div className={labelClasses}>
              <span id={`${uid}-creature`}>{t("creature")}</span>
              <span className="flex min-w-0 items-center gap-2 rounded-ctl border border-line-strong bg-paper p-1.5">
                <IconTile entity={chosen.art} size="sm" className="flex-none" />
                <span className="min-w-0 flex-1 text-small font-extrabold break-words">{chosen.name}</span>
                <Button
                  variant="quiet"
                  size="sm"
                  className="min-h-11 flex-none"
                  onClick={() => {
                    setChosen(null);
                    setPicked(null);
                    setSearch("");
                    setNotice(null);
                  }}
                >
                  {t("change")}
                </Button>
              </span>
            </div>
          ) : (
            <>
              <label className={labelClasses}>
                {t("creature")}
                <TextInput
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("creaturePlaceholder")}
                  autoComplete="off"
                  spellCheck={false}
                  aria-controls={`${uid}-matches`}
                />
              </label>
              <ul id={`${uid}-matches`} aria-label={t("matches")} className="flex flex-col gap-1">
                {matches.map((creature) => (
                  <li key={creature.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setChosen(creature);
                        setNotice(null);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-ctl border border-line-strong bg-chip p-1.5 text-left transition-colors duration-150 hover:border-line-strong"
                    >
                      <IconTile entity={creature.art} size="xs" className="flex-none" />
                      <span className="min-w-0 text-small font-bold break-words">{creature.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {search.trim() && matches.length === 0 && (
                <p role="status" className="text-fine text-muted">
                  {t("noMatch")}
                </p>
              )}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <label className={labelClasses}>
            {t("size")}
            <TextInput
              value={text}
              onChange={(event) => setText(event.target.value)}
              inputMode="decimal"
              maxLength={8}
              autoComplete="off"
              aria-describedby={`${uid}-size-hint`}
            />
            <span id={`${uid}-size-hint`} className="text-fine font-normal text-muted">
              {known ? t("sizeRange", { min: size(known.min), max: size(known.max) }) : t("sizeHint")}
            </span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small font-bold">
            <input
              type="checkbox"
              checked={name.shown}
              onChange={(event) => setPicked(event.target.checked)}
              className="size-5 flex-none accent-[var(--action-deep)]"
            />
            {t("anonymous")}
          </label>
        </div>
      </div>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div>
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? fb("saving") : t("submit")}
        </Button>
      </div>
    </form>
  );
}

function TopTen({
  creature,
  admin,
  stamp,
  onRemoved,
}: {
  creature: string;
  admin: boolean;
  stamp: number;
  onRemoved: (recordId: string) => void;
}) {
  const t = useTranslations("catchRecords");
  const fb = useTranslations("friendBoard");
  const size = useSize();
  const day = useDay();
  const [found, setFound] = useState<{ key: string; data: CreatureCatches | null } | null>(null);
  const key = `${creature}:${stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .creatureCatches(creature)
      .then((data) => {
        if (current) setFound({ key, data });
      })
      .catch(() => {
        if (current) setFound({ key, data: null });
      });
    return () => {
      current = false;
    };
  }, [creature, key]);

  if (!found) {
    return (
      <p role="status" className="text-fine text-muted">
        {t("loading")}
      </p>
    );
  }
  if (!found.data) return <p className="text-fine">{fb("unreachable")}</p>;
  return (
    <ol className="flex flex-col">
      {found.data.records.map((record: CatchEntry, at) => (
        <li
          key={record.id}
          className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-line py-1.5 text-small first:border-t-0"
        >
          <span className="w-6 flex-none text-fine font-extrabold text-muted tabular-nums">{at + 1}</span>
          <span className="font-extrabold tabular-nums">{t("cm", { size: size(record.sizeCm) })}</span>
          <span className="min-w-0 break-words">{record.name ?? t("anonymousName")}</span>
          <span className="text-fine text-muted">{day(record.caughtAt)}</span>
          {admin && (
            <span className="ml-auto">
              <ConfirmButton
                danger
                label={fb("remove")}
                confirmLabel={fb("removeYes")}
                cancelLabel={fb("keep")}
                onConfirm={() => onRemoved(record.id)}
              />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function CatchRecords({ creatures, first = null }: { creatures: RecordCreature[]; first?: TopCatch[] | null }) {
  const t = useTranslations("catchRecords");
  const fb = useTranslations("friendBoard");
  const category = useTranslations("catchRecords.categories");
  const locale = useLocale() as Locale;
  const size = useSize();
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";

  const [filter, setFilter] = useState<Filter>("all");
  const [stamp, setStamp] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(first ? { filter: "all", stamp: 0, records: first } : null);
  const [own, setOwn] = useState<{ key: string; records: OwnCatch[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const byId = useMemo(() => new Map(creatures.map((each) => [each.id, each])), [creatures]);
  const ownKey = `${userId}:${stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .topCatches(filter === "all" ? {} : { category: filter })
      .then((list) => {
        if (current) setLoaded({ filter, stamp, records: list.records });
      })
      .catch(() => {
        if (current) setLoaded({ filter, stamp, records: null });
      });
    return () => {
      current = false;
    };
  }, [filter, stamp]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myCatches()
      .then((mine) => {
        if (current) setOwn({ key: ownKey, records: mine.records });
      })
      .catch(() => {
        if (current) setOwn({ key: ownKey, records: [] });
      });
    return () => {
      current = false;
    };
  }, [userId, ownKey]);

  const reload = () => setStamp((value) => value + 1);
  const waiting = loaded?.filter !== filter || loaded.stamp !== stamp;
  const records = loaded?.records ?? null;
  const mine = userId && own ? own.records : [];

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      setFailed(false);
    } catch {
      setFailed(true);
    }
    reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-board`}
          title={t("board")}
          variant="article"
          className="mb-0"
          action={
            records && !waiting ? (
              <span className="font-bold text-muted tabular-nums">{t("count", { count: records.length })}</span>
            ) : undefined
          }
        />
        <Segmented
          legend={t("filter")}
          name={`${uid}-filter`}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setOpen(null);
          }}
          options={[
            { value: "all" as Filter, label: t("all") },
            ...CRITTER_CATEGORIES.map((each) => ({ value: each as Filter, label: category(each) })),
          ]}
          className="sm:max-w-[30rem]"
        />
        {failed && <Notice tone="error">{t("removeFailed")}</Notice>}
        {!loaded && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !records && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {fb("unreachable")}
            </p>
            <Button variant="secondary" size="compact" onClick={reload}>
              {fb("retry")}
            </Button>
          </div>
        )}
        {records && records.length === 0 && !waiting && (
          <p className="rounded-ctl bg-panel px-3 py-5 text-center text-small text-muted">{t("empty")}</p>
        )}
        {records && records.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn("flex flex-col gap-2 transition-opacity duration-150", waiting && "opacity-60")}
          >
            {records.map((record) => {
              const known = byId.get(record.creature.id);
              const name = known?.name ?? localize(record.creature.name, locale);
              const art = known?.art ?? {
                id: record.creature.id,
                kind: "critter" as const,
                category: record.creature.category,
                icon: record.creature.icon ?? undefined,
              };
              const shown = open === record.creature.id;
              return (
                <li key={record.creature.id} className="panel flex min-w-0 flex-col gap-2 p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <IconTile entity={art} size="md" className="flex-none" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-small leading-tight break-words">
                        <Link
                          href={entityHref({ kind: "critter", slug: record.creature.slug })}
                          className="link"
                        >
                          {name}
                        </Link>
                      </h3>
                      <p className="text-fine text-muted">
                        {record.name ?? t("anonymousName")} · {day(record.caughtAt)}
                      </p>
                    </div>
                    <span className="flex-none font-display text-lead font-extrabold tabular-nums">
                      {t("cm", { size: size(record.sizeCm) })}
                    </span>
                  </div>
                  <div>
                    <Button
                      variant="quiet"
                      size="compact"
                      aria-expanded={shown}
                      onClick={() => setOpen(shown ? null : record.creature.id)}
                    >
                      {shown ? t("hideTop") : t("showTop")}
                    </Button>
                  </div>
                  {shown && (
                    <TopTen
                      creature={record.creature.id}
                      admin={admin}
                      stamp={stamp}
                      onRemoved={(recordId) => act(() => editorApi.removeCatch(recordId))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby={`${uid}-yours`} className="panel flex flex-col gap-3">
        <LeafHeading id={`${uid}-yours`} title={t("yours")} className="mb-0" />
        <details className="group rounded-ctl bg-note">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3.5 font-display font-extrabold [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden
              className="size-4 flex-none transition-transform duration-150 group-open:rotate-180"
              strokeWidth={3}
            />
            {t("rulesTitle")}
          </summary>
          <ul className="flex list-disc flex-col gap-1 px-3.5 pb-3 pl-9 text-small">
            <li>{t("rules.best")}</li>
            <li>{t("rules.range")}</li>
            <li>{t("rules.name")}</li>
            <li>{t("rules.honest")}</li>
          </ul>
        </details>
        {(account.status === "idle" || account.status === "loading") && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{t("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{t("signInLead")}</p>
            <a rel="nofollow" href={signInHref(RECORDS_PATH)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {userId && <SubmitForm key={userId} creatures={creatures} mine={mine} onSaved={reload} />}
        {userId && mine.length > 0 && (
          <div>
            <h3 className="text-subhead">{t("mine", { count: mine.length })}</h3>
            <ul className="mt-1 flex flex-col">
              {mine.map((record) => {
                const creature = byId.get(record.creature);
                return (
                  <li
                    key={record.id}
                    className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-line py-1.5 text-small first:border-t-0"
                  >
                    <span className="min-w-0 font-bold break-words">{creature?.name ?? record.creature}</span>
                    <span className="font-extrabold tabular-nums">{t("cm", { size: size(record.sizeCm) })}</span>
                    {record.anonymous && <span className="text-fine text-muted">{t("anonymousName")}</span>}
                    <span className="ml-auto">
                      <ConfirmButton
                        label={t("delete")}
                        confirmLabel={fb("deleteYes")}
                        cancelLabel={fb("keep")}
                        onConfirm={() => act(() => editorApi.deleteCatch(record.creature))}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
