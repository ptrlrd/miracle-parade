"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { readPlayer } from "@/app/components/account/player-store";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Check, Copy, Trash2 } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { Button, Select, Status, Tag, TextInput, buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  ApiError,
  editorApi,
  signInHref,
  type FriendCard,
  type OwnFriendCard,
} from "@/lib/editor-api";
import {
  FRIEND_GALAXIES,
  FRIEND_NAME_MAX,
  FRIEND_NOTE_MAX,
  FRIEND_SERVERS,
  checkFriendCard,
  textLength,
  tidyText,
  type FriendCardDraft,
} from "@/lib/friend-card";

const COPIED_MS = 2000;
const EMPTY: FriendCardDraft = { starCode: "", name: "", server: "", galaxy: "", note: "" };

interface Filter {
  server: string;
  galaxy: string;
}

interface Loaded {
  filter: Filter;
  cards: FriendCard[] | null;
  limit: number;
}

interface FormNotice {
  tone: "done" | "error";
  text: string;
  field?: keyof FriendCardDraft;
}

function useDay(): (date: string) => string {
  const format = useSiteFormatter();
  return (date) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.className = "fixed opacity-0";
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    field.remove();
    return copied;
  }
}

export function CopyCode({ code }: { code: string }) {
  const t = useTranslations("friendBoard");
  const [copied, setCopied] = useState(false);

  async function copy() {
    const done = await copyText(code);
    setCopied(done);
    if (done) window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={t("copy", { code })}
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "max-w-full")}
    >
      {copied ? (
        <Check aria-hidden className="size-4 flex-none" strokeWidth={3} />
      ) : (
        <Copy aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
      )}
      <span className="min-w-0 truncate tracking-wide tabular-nums">{code}</span>
      <span role="status" className={copied ? "text-fine" : "sr-only"}>
        {copied ? t("copied") : ""}
      </span>
    </button>
  );
}

export function ConfirmButton({
  label,
  confirmLabel,
  cancelLabel,
  disabled,
  danger = false,
  onConfirm,
}: {
  label: string;
  confirmLabel: string;
  cancelLabel: string;
  disabled?: boolean;
  danger?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        variant="quiet"
        size="sm"
        disabled={disabled}
        onClick={() => setAsking(true)}
        className={danger ? "text-danger!" : undefined}
      >
        <Trash2 aria-hidden className="size-4" strokeWidth={2.6} />
        {label}
      </Button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="quiet" size="sm" onClick={() => setAsking(false)}>
        {cancelLabel}
      </Button>
    </span>
  );
}

function draftOf(card: OwnFriendCard): FriendCardDraft {
  return {
    starCode: card.starCode,
    name: card.name,
    server: card.server,
    galaxy: card.galaxy,
    note: card.note,
  };
}

function OwnCardForm({
  card,
  onChanged,
}: {
  card: OwnFriendCard | null;
  onChanged: (card: OwnFriendCard | null) => void;
}) {
  const t = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const galaxyName = useTranslations("galaxy");
  const day = useDay();
  const uid = useId();
  const [draft, setDraft] = useState<FriendCardDraft>(() => {
    if (card) return draftOf(card);
    const player = readPlayer();
    return { ...EMPTY, starCode: player.starCode, server: player.server };
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const set = (field: keyof FriendCardDraft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const invalid = (field: keyof FriendCardDraft) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return t("errors.failed");
    if (error.status === 429) return t("errors.slow");
    if (error.status === 401) return t("errors.signedOut");
    if (error.status === 422) return error.message || t("errors.refused");
    return t("errors.failed");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkFriendCard(draft);
    if (!check.ok) {
      setNotice({ tone: "error", text: t(`errors.${check.error}`), field: check.field });
      return;
    }
    setBusy(true);
    try {
      const saved = await editorApi.saveFriendCard(check.card);
      setDraft(draftOf(saved.card));
      setNotice({ tone: "done", text: t("saved") });
      onChanged(saved.card);
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await editorApi.deleteFriendCard();
      setDraft(EMPTY);
      setNotice({ tone: "done", text: t("deleted") });
      onChanged(null);
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const counter = (value: string, max: number) => (
    <span className="text-fine font-bold text-muted tabular-nums">
      {textLength(tidyText(value))}/{max}
    </span>
  );
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClasses}>
          {t("starCode")}
          <TextInput
            value={draft.starCode}
            onChange={set("starCode")}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={invalid("starCode")}
            aria-describedby={`${uid}-code-hint`}
            required
          />
          <span id={`${uid}-code-hint`} className="text-fine font-normal text-muted">
            {t("starCodeHint")}
          </span>
        </label>
        <label className={labelClasses}>
          <span className="flex items-baseline justify-between gap-2">
            {t("name")}
            {counter(draft.name, FRIEND_NAME_MAX)}
          </span>
          <TextInput
            value={draft.name}
            onChange={set("name")}
            maxLength={FRIEND_NAME_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("name")}
          />
        </label>
        <label className={labelClasses}>
          {t("server")}
          <Select
            value={draft.server}
            onChange={set("server")}
            aria-invalid={invalid("server")}
            required
          >
            <option value="">{t("chooseServer")}</option>
            {FRIEND_SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClasses}>
          {t("galaxy")}
          <Select
            value={draft.galaxy}
            onChange={set("galaxy")}
            aria-invalid={invalid("galaxy")}
            required
          >
            <option value="">{t("chooseGalaxy")}</option>
            {FRIEND_GALAXIES.map((galaxy) => (
              <option key={galaxy} value={galaxy}>
                {galaxyName(galaxy)}
              </option>
            ))}
          </Select>
        </label>
        <label className={cn(labelClasses, "sm:col-span-2")}>
          <span className="flex items-baseline justify-between gap-2">
            {t("note")}
            {counter(draft.note, FRIEND_NOTE_MAX)}
          </span>
          <TextInput
            value={draft.note}
            onChange={set("note")}
            maxLength={FRIEND_NOTE_MAX * 3}
            placeholder={t("notePlaceholder")}
            autoComplete="off"
            aria-invalid={invalid("note")}
          />
        </label>
      </div>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? t("saving") : card ? t("update") : t("post")}
        </Button>
        {card && (
          <ConfirmButton
            label={t("delete")}
            confirmLabel={t("deleteYes")}
            cancelLabel={t("keep")}
            disabled={busy}
            onConfirm={remove}
          />
        )}
      </div>
      {card && (
        <p className="text-fine text-muted">{t("expires", { date: day(card.expiresOn) })}</p>
      )}
    </form>
  );
}

export function FriendBoard() {
  const t = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const galaxyName = useTranslations("galaxy");
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";

  const [filter, setFilter] = useState<Filter>({ server: "", galaxy: "" });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [own, setOwn] = useState<{ userId: string; card: OwnFriendCard | null } | null>(null);
  const [removeFailed, setRemoveFailed] = useState(false);

  useEffect(() => {
    let current = true;
    editorApi
      .friendCards(filter)
      .then((list) => {
        if (current) setLoaded({ filter, cards: list.cards, limit: list.limit });
      })
      .catch(() => {
        if (current) setLoaded({ filter, cards: null, limit: 0 });
      });
    return () => {
      current = false;
    };
  }, [filter]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myFriendCard()
      .then((mine) => {
        if (current) setOwn({ userId, card: mine.card });
      })
      .catch(() => {
        if (current) setOwn({ userId, card: null });
      });
    return () => {
      current = false;
    };
  }, [userId]);

  const reload = () => setFilter({ ...filter });
  const mine = own && own.userId === userId ? own : null;
  const waiting = loaded?.filter !== filter;
  const cards = loaded?.cards ?? null;
  const filtered = Boolean(filter.server || filter.galaxy);

  async function removeCard(cardId: string) {
    try {
      await editorApi.removeFriendCard(cardId);
      setRemoveFailed(false);
      if (mine?.card?.id === cardId && userId) setOwn({ userId, card: null });
    } catch {
      setRemoveFailed(true);
    }
    reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${uid}-rules`} className="rounded-ctl bg-note px-3.5 py-3">
        <h2 id={`${uid}-rules`} className="text-lead">
          {t("rulesTitle")}
        </h2>
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-small">
          <li>{t("rules.one")}</li>
          <li>{t("rules.expires")}</li>
          <li>{t("rules.links")}</li>
          <li>{t("rules.kind")}</li>
          <li>{t("rules.shown")}</li>
        </ul>
      </section>

      <section aria-labelledby={`${uid}-yours`} className="panel flex flex-col gap-3">
        <h2 id={`${uid}-yours`}>{t("yours")}</h2>
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {t("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{t("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{t("signInLead")}</p>
            <a href={signInHref("/tools/friend-board")} className={buttonClasses()}>
              {t("signIn")}
            </a>
          </div>
        )}
        {userId && mine && (
          <OwnCardForm
            key={userId}
            card={mine.card}
            onChanged={(card) => {
              setOwn({ userId, card });
              reload();
            }}
          />
        )}
      </section>

      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={`${uid}-board`}>{t("board")}</h2>
          {cards && (
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("count", { count: cards.length })}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:max-w-[30rem]">
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterServer")}
            <Select
              value={filter.server}
              onChange={(event) => setFilter({ ...filter, server: event.target.value })}
            >
              <option value="">{t("allServers")}</option>
              {FRIEND_SERVERS.map((server) => (
                <option key={server} value={server}>
                  {serverName(server)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterGalaxy")}
            <Select
              value={filter.galaxy}
              onChange={(event) => setFilter({ ...filter, galaxy: event.target.value })}
            >
              <option value="">{t("allGalaxies")}</option>
              {FRIEND_GALAXIES.map((galaxy) => (
                <option key={galaxy} value={galaxy}>
                  {galaxyName(galaxy)}
                </option>
              ))}
            </Select>
          </label>
        </div>

        {removeFailed && <Notice tone="error">{t("removeFailed")}</Notice>}
        {!loaded && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !cards && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {t("unreachable")}
            </p>
            <Button variant="secondary" size="sm" onClick={reload}>
              {t("retry")}
            </Button>
          </div>
        )}
        {cards && cards.length === 0 && (
          <p className="text-small text-muted">{filtered ? t("emptyFiltered") : t("empty")}</p>
        )}
        {cards && cards.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn(
              "grid gap-2.5 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3",
              waiting && "opacity-60",
            )}
          >
            {cards.map((card) => (
              <li key={card.id} className="panel flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="min-w-0 text-lead break-words">{card.name || t("noName")}</h3>
                  {mine?.card?.id === card.id && <Status kind="added">{t("mine")}</Status>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Tag>{serverName(card.server)}</Tag>
                  <Tag>{galaxyName(card.galaxy)}</Tag>
                </div>
                {card.note && <p className="text-small break-words">{card.note}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <CopyCode code={card.starCode} />
                  <span className="text-fine text-muted">
                    {t("posted", { date: day(card.postedOn) })}
                  </span>
                </div>
                {admin && (
                  <div>
                    <ConfirmButton
                      danger
                      label={t("remove")}
                      confirmLabel={t("removeYes")}
                      cancelLabel={t("keep")}
                      onConfirm={() => removeCard(card.id)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {cards && loaded && cards.length >= loaded.limit && loaded.limit > 0 && (
          <p className="text-fine text-muted">{t("capped", { count: loaded.limit })}</p>
        )}
      </section>
    </div>
  );
}
