"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, IconTile, Tag, TextInput, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/locales";
import { editorApi, type EditorEntity, type Me, type Revision } from "@/lib/editor-api";
import { entityHref } from "@/lib/entity-links";
import { artSource } from "@/lib/placeholder-art";
import { ENTITY_KINDS, type EntityKind } from "@/types/game-data";
import { ContributeFrame } from "./ContributeFrame";
import { LocaleFields, Notice, useErrorText, useLoad } from "./shared";

const PAGE = 30;

export function editHref(entryId: string): string {
  return `/contribute/edit?entry=${encodeURIComponent(entryId)}`;
}

export function EntryId({ entry }: { entry: EditorEntity }) {
  const t = useTranslations("editor.naming");
  return (
    <>
      {entry.gameId ? t("gameFile") : t("entryId")}{" "}
      <code className="font-bold text-ink">{entry.gameId ?? entry.id}</code>
    </>
  );
}

function Row({ entry, me }: { entry: EditorEntity; me: Me }) {
  const t = useTranslations("editor");
  const k = useTranslations("kinds");
  const errorText = useErrorText();
  const locale = useLocale() as Locale;
  const [names, setNames] = useState<Record<Locale, string>>(
    () => Object.fromEntries(LOCALES.map((l) => [l, entry.name[l] ?? ""])) as Record<Locale, string>,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Revision | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const name: Record<string, string> = {};
    for (const locale of LOCALES) {
      const text = names[locale].trim();
      if (text && text !== (entry.name[locale] ?? "")) name[locale] = text;
    }
    if (Object.keys(name).length === 0) return;
    setBusy(true);
    setError("");
    try {
      setResult(await editorApi.submitEdit(entry.id, { name, comment: t("naming.comment") }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="panel grid gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)]">
      <IconTile entity={artSource(entry)} size="lg" />
      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <Tag>{k(entry.kind)}</Tag>
          <span className="min-w-0 text-fine break-all text-muted">
            <EntryId entry={entry} />
          </span>
          {entry.pendingEdits > 0 && !result && (
            <span className="rounded-full bg-tag-warning px-2 text-micro leading-[1.125rem] font-extrabold text-tag-warning-ink">
              {t("naming.inReview", { count: entry.pendingEdits })}
            </span>
          )}
        </div>
        {result ? (
          <Notice tone="done">
            {result.status === "approved" && result.entity.slug
              ? t.rich("naming.published", {
                  name: names.eng.trim(),
                  link: (chunks) => (
                    <Link
                      href={entityHref({ kind: result.entity.kind, slug: result.entity.slug! })}
                      className="underline"
                    >
                      {chunks}
                    </Link>
                  ),
                })
              : t("naming.sent", {
                  name:
                    names[DEFAULT_LOCALE].trim() ||
                    names[locale].trim() ||
                    LOCALES.map((code) => names[code].trim()).find(Boolean) ||
                    "",
                })}
          </Notice>
        ) : (
          <form onSubmit={submit} className="flex flex-wrap items-end gap-2.5">
            <LocaleFields
              filled={(code) => !!entry.name[code]}
              className="flex w-full flex-wrap items-end gap-2.5"
            >
              {(code) => (
                <label key={code} className="flex min-w-44 flex-1 flex-col gap-1 text-fine font-extrabold">
                  {t("nameIn", { language: t(`languages.${code}`) })}
                  <TextInput
                    value={names[code]}
                    onChange={(event) => setNames({ ...names, [code]: event.target.value })}
                    maxLength={200}
                    autoComplete="off"
                    required={code === DEFAULT_LOCALE && !entry.name[DEFAULT_LOCALE]}
                  />
                </label>
              )}
            </LocaleFields>
            <Button type="submit" disabled={busy}>
              {me.permissions.publishDirectly ? t("naming.publish") : t("naming.send")}
            </Button>
            <Link href={editHref(entry.id)} className="link py-2 text-small">
              {t("naming.fullForm")}
            </Link>
          </form>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </li>
  );
}

function Queue({ me }: { me: Me }) {
  const t = useTranslations("editor");
  const k = useTranslations("kindsPlural");
  const errorText = useErrorText();
  const [kind, setKind] = useState<EntityKind | undefined>(undefined);
  const filter = kind ?? "all";
  const first = useLoad(`naming:${filter}`, () => editorApi.namingQueue({ kind, limit: PAGE }));
  const [later, setLater] = useState<{ filter: string; items: EditorEntity[] }>({
    filter,
    items: [],
  });
  const [moreError, setMoreError] = useState("");
  const [busy, setBusy] = useState(false);

  const items = first.data
    ? [...first.data.items, ...(later.filter === filter ? later.items : [])]
    : null;
  const total = first.data?.total ?? 0;
  const error = first.error || moreError;

  async function more(offset: number) {
    setBusy(true);
    setMoreError("");
    try {
      const page = await editorApi.namingQueue({ kind, limit: PAGE, offset });
      setLater((current) => ({
        filter,
        items: [...(current.filter === filter ? current.items : []), ...page.items],
      }));
    } catch (failure) {
      setMoreError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="max-w-measure">{t("naming.lead")}</p>
      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label={t("naming.filter")}>
        <button
          type="button"
          aria-pressed={kind === undefined}
          onClick={() => setKind(undefined)}
          className={chipClasses({ pressed: kind === undefined })}
        >
          {t("naming.all")}
        </button>
        {ENTITY_KINDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={chipClasses({ pressed: kind === value })}
          >
            {k(value)}
          </button>
        ))}
      </div>
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
      {items === null && !error && <p className="mt-4 text-muted">{t("loading")}</p>}
      {items !== null && items.length === 0 && (
        <Notice className="mt-4">{t("naming.empty")}</Notice>
      )}
      {items !== null && items.length > 0 && (
        <>
          <p className="mt-4 text-small font-bold text-muted" aria-live="polite">
            {t("naming.count", { count: total })}
          </p>
          <ul className="mt-2 flex flex-col gap-3">
            {items.map((entry) => (
              <Row key={entry.id} entry={entry} me={me} />
            ))}
          </ul>
          {items.length < total && (
            <Button
              variant="secondary"
              className="mt-4"
              disabled={busy}
              onClick={() => void more(items.length)}
            >
              {t("more")}
            </Button>
          )}
        </>
      )}
    </>
  );
}

export function NamingQueue() {
  return <ContributeFrame tab="naming">{(me) => <Queue me={me} />}</ContributeFrame>;
}
