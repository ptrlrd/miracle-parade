"use client";

import { useCallback, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { ApiError, type Change, type Revision, type RevisionStatus } from "@/lib/editor-api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const textareaClasses =
  "block w-full min-w-0 rounded-ctl border border-line-strong bg-paper px-4 py-2.5 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong sm:text-small";

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "done" | "error";
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-ctl px-3.5 py-2.5 text-small font-bold",
        tone === "info" && "bg-note",
        tone === "done" && "bg-tag-positive text-tag-positive-ink",
        tone === "error" && "bg-tag-warning text-tag-warning-ink",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function useErrorText(): (error: unknown) => string {
  const t = useTranslations("editor");
  return (error) => {
    if (error instanceof ApiError) {
      if (error.status === 401) return t("errors.signedOut");
      if (error.status === 429) return t("errors.tooFast");
      if (error.message) return error.message;
    }
    return t("errors.generic");
  };
}

export function useLoad<T>(key: string | null, fetcher: () => Promise<T>) {
  const errorText = useErrorText();
  const [result, setResult] = useState<{
    key: string;
    stamp: number;
    data?: T;
    error?: string;
  } | null>(null);
  const [tick, setTick] = useState(0);
  const run = useEffectEvent(fetcher);
  const explain = useEffectEvent(errorText);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    const stamp = (previous: { stamp: number } | null) => (previous?.stamp ?? 0) + 1;
    run().then(
      (data) => live && setResult((previous) => ({ key, stamp: stamp(previous), data })),
      (failure: unknown) =>
        live && setResult((previous) => ({ key, stamp: stamp(previous), error: explain(failure) })),
    );
    return () => {
      live = false;
    };
  }, [key, tick]);
  const current = result?.key === key ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? "",
    stamp: current?.stamp ?? 0,
    reload: useCallback(() => setTick((n) => n + 1), []),
  };
}

export function useEntryName(): (name: Localized | undefined | null) => string {
  const locale = useLocale() as Locale;
  const t = useTranslations("editor");
  return (name) => localize(name, locale) || t("unnamed");
}

const STATUS_TONE: Record<RevisionStatus, string> = {
  pending: "bg-tag-warning text-tag-warning-ink",
  approved: "bg-tag-positive text-tag-positive-ink",
  rejected: "bg-panel-edge text-ink",
  reverted: "bg-panel-edge text-ink",
};

export function StatusChip({ status }: { status: RevisionStatus }) {
  const t = useTranslations("editor.status");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-ctl px-2 py-px text-micro leading-[1.125rem] font-extrabold whitespace-nowrap",
        STATUS_TONE[status],
      )}
    >
      {t(status)}
    </span>
  );
}

function usePathLabel(): (path: string) => string {
  const { fields, languages }: { fields: Record<string, string>; languages: Record<string, string> } =
    useMessages().editor;
  return (path) => {
    const [head, tail] = path.split(".");
    if (head === "override") return fields[tail] ?? tail;
    const label = fields[head] ?? head;
    return tail && isLocale(tail) ? `${label} (${languages[tail]})` : label;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function useValueText(): (path: string, value: unknown) => string {
  const t = useTranslations();
  const messages = useMessages();
  const states: Record<string, string> = messages.editor.visibility;
  const pronouns: Record<string, string> = messages.pronouns;
  const galaxies: Record<string, string> = messages.galaxy;
  const languages: Record<string, string> = messages.editor.languages;
  const format = useSiteFormatter();
  return (path, value) => {
    if (value === null || value === undefined || value === "") return t("editor.diff.empty");
    if (typeof value === "boolean") return value ? t("common.yes") : t("common.no");
    if (path === "visibility") return states[String(value)] ?? String(value);
    if (path === "override.pronouns") return pronouns[String(value)] ?? String(value);
    if (path === "override.galaxy") return galaxies[String(value)] ?? String(value);
    if (isRecord(value)) {
      if (typeof value.month === "number" && typeof value.day === "number") {
        return format.dateTime(new Date(Date.UTC(2024, value.month - 1, value.day)), {
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        });
      }
      if (typeof value.w === "number" && typeof value.h === "number") {
        return `${value.w} × ${value.h}`;
      }
      return Object.entries(value)
        .map(([key, text]) => `${languages[key] ?? key}: ${String(text)}`)
        .join(" / ");
    }
    return String(value);
  };
}

export interface OwnChange {
  label: ReactNode;
  value: (value: unknown) => ReactNode;
}

export type OwnChanges = (path: string, entity: string) => OwnChange | null;

export function ChangeTable({ changes, entity, own }: { changes: Change[]; entity: string; own?: OwnChanges }) {
  const t = useTranslations("editor.diff");
  const label = usePathLabel();
  const text = useValueText();
  if (changes.length === 0) return <p className="text-small text-muted">{t("none")}</p>;
  return (
    <div className="overflow-x-auto rounded-ctl">
      <table className="wiki-table">
        <thead>
          <tr>
            <th scope="col">{t("field")}</th>
            <th scope="col">{t("before")}</th>
            <th scope="col">{t("after")}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => {
            const special = own?.(change.path, entity);
            const shown = (value: unknown) => (special ? special.value(value) : text(change.path, value));
            return (
              <tr key={change.path}>
                <th scope="row" className="w-1/4 min-w-28 font-semibold">
                  {special ? special.label : label(change.path)}
                </th>
                <td className="w-[37.5%] min-w-32 whitespace-pre-wrap text-muted">
                  {shown(change.before ?? change.game)}
                </td>
                <td className="min-w-32 font-bold whitespace-pre-wrap">{shown(change.after ?? change.game)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RevisionCard({
  revision,
  showEntry = true,
  actions,
  own,
}: {
  revision: Revision;
  own?: OwnChanges;
  showEntry?: boolean;
  actions?: ReactNode;
}) {
  const t = useTranslations("editor");
  const k = useTranslations("kinds");
  const format = useSiteFormatter();
  const entryName = useEntryName();
  const { entity } = revision;
  const proposed = revision.diff.find((change) => change.path === "name.eng")?.after;
  const written = entity.kind === "guide" || entity.kind === "page";
  const name =
    written && !entity.name?.eng && typeof proposed === "string"
      ? proposed
      : entryName(entity.name);
  const when = format.dateTime(new Date(revision.createdAt), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const who = revision.author?.username ?? t("revision.unknownAuthor");
  return (
    <article className="panel flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        {showEntry && (
          <h3 className="mr-1 min-w-0 text-subhead break-words">
            {entity.visibility === "public" && entity.slug ? (
              <Link href={entityHref({ ...entity, slug: entity.slug })} className="link">
                {name}
              </Link>
            ) : (
              name
            )}
          </h3>
        )}
        {showEntry && <Tag>{k(entity.kind)}</Tag>}
        {entity.section && <Tag>{t("add.inSection", { section: entity.section })}</Tag>}
        {revision.action !== "edit" && <Tag>{t(`action.${revision.action}`)}</Tag>}
        <StatusChip status={revision.status} />
        <span className="text-fine text-muted">
          {t("revision.byline", { name: who, when })}
          {revision.byBot && ` · ${t("revision.bot")}`}
        </span>
      </header>
      {revision.comment && (
        <p className="text-small">
          <b className="font-extrabold">{t("revision.summary")}</b> {revision.comment}
        </p>
      )}
      <ChangeTable changes={revision.diff} entity={entity.id} own={own} />
      {revision.reviewNote && (
        <p className="text-small">
          <b className="font-extrabold">
            {t("revision.reviewNote", { name: revision.reviewer?.username ?? "" })}
          </b>{" "}
          {revision.reviewNote}
        </p>
      )}
      {actions}
    </article>
  );
}

export function LocaleFields({
  filled,
  className,
  children,
}: {
  filled: (locale: Locale) => boolean;
  className?: string;
  children: (locale: Locale) => ReactNode;
}) {
  const t = useTranslations("editor");
  const current = useLocale() as Locale;
  const [shown] = useState(() =>
    LOCALES.filter((locale) => locale === DEFAULT_LOCALE || locale === current || filled(locale)),
  );
  const rest = LOCALES.filter((locale) => !shown.includes(locale));
  return (
    <>
      <div className={className}>{shown.map(children)}</div>
      {rest.length > 0 && (
        <details className="mt-3 w-full">
          <summary className="cursor-pointer text-fine font-extrabold">
            {t("moreLanguages", { count: rest.length })}
          </summary>
          <div className={cn("mt-3", className)}>{rest.map(children)}</div>
        </details>
      )}
    </>
  );
}
