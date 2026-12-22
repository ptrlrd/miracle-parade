"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { readPlayer } from "@/app/components/account/player-store";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Trash2 } from "lucide-react";
import { useSocial } from "@/app/components/blueprints/social-store";
import { ChipPicker, languageOptions, useDetailNames } from "@/app/components/profile/ProfileParts";
import { PassportLink } from "@/app/components/passport/PassportLink";
import { Link } from "@/i18n/navigation";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { BoardRules } from "@/app/components/tools/BoardRules";
import {
  Button,
  CopyText,
  EmptyState,
  LeafHeading,
  Select,
  Status,
  Tag,
  TextInput,
  buttonClasses,
} from "@/app/components/ui";
import { creatorHref, type CreatorProfile } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import {
  ApiError,
  editorApi,
  signInHref,
  type FriendCard,
  type OwnFriendCard,
} from "@/lib/editor-api";
import { LANGUAGES_MAX, LOOKING_FOR, LOOKING_MAX, PLAY_TIMES, PROFILE_LANGUAGES } from "@/lib/profile-details";
import {
  FRIEND_GALAXIES,
  FRIEND_NAME_MAX,
  FRIEND_NOTE_MAX,
  FRIEND_SERVERS,
  checkFriendCard,
  retargetStarCode,
  textLength,
  tidyText,
  type FriendCardDraft,
} from "@/lib/friend-card";
import { scriptLang } from "@/lib/text-lang";

const EMPTY: FriendCardDraft = {
  starCode: "",
  name: "",
  server: "",
  galaxy: "",
  note: "",
  languages: [],
  lookingFor: [],
  playTime: "",
  adult: false,
};

interface Filter {
  server: string;
  galaxy: string;
  language: string;
  looking: string;
  time: string;
  adults: "" | "true";
}

const NO_FILTER: Filter = { server: "", galaxy: "", language: "", looking: "", time: "", adults: "" };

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


export { copyText } from "@/app/components/ui";

export function CopyCode({ code }: { code: string }) {
  const t = useTranslations("friendBoard");
  return <CopyText text={code} label={t("copy", { code })} />;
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
  const box = useRef<HTMLSpanElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    box.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
  }, [asking]);

  function ask(next: boolean) {
    refocus.current = true;
    setAsking(next);
  }

  if (!asking) {
    return (
      <span ref={box} className="inline-flex">
        <Button
          variant="quiet"
          size="sm"
          disabled={disabled}
          onClick={() => ask(true)}
          className={cn("max-lg:min-h-11!", danger && "text-danger!")}
        >
          <Trash2 aria-hidden className="size-4" strokeWidth={2.6} />
          {label}
        </Button>
      </span>
    );
  }
  return (
    <span ref={box} className="inline-flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        className="max-lg:min-h-11!"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="quiet" size="sm" className="max-lg:min-h-11!" onClick={() => ask(false)}>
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
    languages: card.languages,
    lookingFor: card.lookingFor,
    playTime: card.playTime,
    adult: card.adult,
  };
}

function OwnCardForm({
  card,
  profile,
  onChanged,
}: {
  card: OwnFriendCard | null;
  profile: CreatorProfile | null;
  onChanged: (card: OwnFriendCard | null) => void;
}) {
  const t = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const galaxyName = useTranslations("galaxy");
  const tp = useTranslations("profile");
  const day = useDay();
  const uid = useId();
  const [draft, setDraft] = useState<FriendCardDraft>(() => {
    if (card) return draftOf(card);
    const player = readPlayer();
    return {
      ...EMPTY,
      starCode: player.starCode,
      name: player.name.slice(0, FRIEND_NAME_MAX),
      server: player.server || profile?.server || "",
      galaxy: profile?.galaxy ?? "",
      languages: profile?.languages ?? [],
      lookingFor: profile?.lookingFor ?? [],
      playTime: profile?.playTime ?? "",
      adult: profile?.adult ?? false,
    };
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const set = (field: "starCode" | "name" | "server" | "galaxy" | "note" | "playTime") => (event: { target: { value: string } }) =>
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
    const check = checkFriendCard(draft, card?.starCode);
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
          <StarCodeInput
            value={draft.starCode}
            server={draft.server}
            onCode={(code, server) => setDraft({ ...draft, starCode: code, server: server ?? draft.server })}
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
            onChange={(event) =>
              setDraft({ ...draft, server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })
            }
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
        <div className="sm:col-span-2">
          <ChipPicker
            legend={tp("languages")}
            hint={tp("pickUpTo", { max: LANGUAGES_MAX })}
            options={languageOptions(PROFILE_LANGUAGES)}
            selected={draft.languages}
            max={LANGUAGES_MAX}
            onChange={(languages) => setDraft({ ...draft, languages })}
          />
        </div>
        <div className="sm:col-span-2">
          <ChipPicker
            legend={tp("lookingFor")}
            hint={tp("pickUpTo", { max: LOOKING_MAX })}
            options={LOOKING_FOR.map((tag) => ({ value: tag, label: tp(`looking.${tag}`) }))}
            selected={draft.lookingFor}
            max={LOOKING_MAX}
            onChange={(lookingFor) => setDraft({ ...draft, lookingFor })}
          />
        </div>
        <label className={labelClasses}>
          {tp("playTime")}
          <Select value={draft.playTime} onChange={set("playTime")} aria-invalid={invalid("playTime")}>
            <option value="">{tp("notSet")}</option>
            {PLAY_TIMES.map((time) => (
              <option key={time} value={time}>
                {tp(`times.${time}`)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-h-11 items-center gap-2.5 self-end rounded-ctl bg-note px-3 text-small font-bold">
          <input
            type="checkbox"
            checked={draft.adult}
            onChange={(event) => setDraft({ ...draft, adult: event.target.checked })}
            className="size-4 flex-none accent-[var(--action)]"
          />
          {tp("adult")}
        </label>
      </div>
      {profile && <p className="text-fine text-muted">{t("fromProfile")}</p>}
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
  const tp = useTranslations("profile");
  const names = useDetailNames();
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const social = useSocial({ eager: true });
  const profile = social.status === "ready" ? social.me.profile : null;
  const socialSettled = social.status === "ready" || social.status === "unavailable" || social.status === "signedOut";
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";

  const [filter, setFilter] = useState<Filter>(NO_FILTER);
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
  const filtered = Object.values(filter).some(Boolean);
  const bare = Boolean(cards && cards.length === 0 && !filtered);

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
      <BoardRules
        title={t("rulesTitle")}
        rules={[t("rules.one"), t("rules.expires"), t("rules.links"), t("rules.kind"), t("rules.shown")]}
      />

      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-board`}
          title={t("board")}
          count={cards?.length}
          className="mb-0"
          action={
            <a href={`#${uid}-yours`} className="link inline-flex min-h-11 items-center font-bold">
              {t("yours")}
            </a>
          }
        />
        <div className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6", bare && "hidden")}>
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
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterLanguage")}
            <Select value={filter.language} onChange={(event) => setFilter({ ...filter, language: event.target.value })}>
              <option value="">{t("allLanguages")}</option>
              {languageOptions(PROFILE_LANGUAGES).map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterLooking")}
            <Select value={filter.looking} onChange={(event) => setFilter({ ...filter, looking: event.target.value })}>
              <option value="">{t("anyLooking")}</option>
              {LOOKING_FOR.map((tag) => (
                <option key={tag} value={tag}>
                  {tp(`looking.${tag}`)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterTime")}
            <Select value={filter.time} onChange={(event) => setFilter({ ...filter, time: event.target.value })}>
              <option value="">{t("anyTime")}</option>
              {PLAY_TIMES.map((time) => (
                <option key={time} value={time}>
                  {tp(`times.${time}`)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterAudience")}
            <Select
              value={filter.adults}
              onChange={(event) => setFilter({ ...filter, adults: event.target.value === "true" ? "true" : "" })}
            >
              <option value="">{t("everyone")}</option>
              <option value="true">{t("adultsOnly")}</option>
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
          <EmptyState
            mark="friend"
            action={
              filtered ? (
                <Button variant="secondary" size="compact" onClick={() => setFilter(NO_FILTER)}>
                  {t("showAll")}
                </Button>
              ) : account.status === "signedOut" ? (
                <a rel="nofollow" href={signInHref("/tools/friend-board")} className={buttonClasses({ size: "compact" })}>
                  {t("signIn")}
                </a>
              ) : (
                <a href={`#${uid}-yours`} className={buttonClasses({ size: "compact" })}>
                  {t("post")}
                </a>
              )
            }
          >
            {filtered ? t("emptyFiltered") : t("empty")}
          </EmptyState>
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
                  <h3 className="min-w-0 text-lead break-words" lang={scriptLang(card.name)}>{card.name || t("noName")}</h3>
                  {mine?.card?.id === card.id && <Status kind="added">{t("mine")}</Status>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Tag>{serverName(card.server)}</Tag>
                  <Tag>{galaxyName(card.galaxy)}</Tag>
                  {card.playTime && <Tag>{names.time(card.playTime)}</Tag>}
                  {card.adult && <Tag>{tp("adultBadge")}</Tag>}
                </div>
                {(card.languages.length > 0 || card.lookingFor.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {card.languages.map((code) => (
                      <Tag key={code}>{names.language(code)}</Tag>
                    ))}
                    {card.lookingFor.map((tag) => (
                      <Tag key={tag}>{names.looking(tag)}</Tag>
                    ))}
                  </div>
                )}
                {card.note && <p className="text-small break-words" lang={scriptLang(card.note)}>{card.note}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <CopyCode code={card.starCode} />
                  <span className="text-fine text-muted">
                    {t("posted", { date: day(card.postedOn) })}
                  </span>
                </div>
                {card.profile && (
                  <Link href={creatorHref(card.profile)} className="link self-start text-small font-bold">
                    {t("fullProfile")}
                  </Link>
                )}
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

      <section
        id={`${uid}-yours`}
        aria-labelledby={`${uid}-yours-title`}
        className="panel flex scroll-mt-[calc(var(--spacing-header)+1rem)] flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id={`${uid}-yours-title`}>{t("yours")}</h2>
          <PassportLink label={t("makePassport")} />
        </div>
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {t("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{t("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{t("signInLead")}</p>
            <a rel="nofollow" href={signInHref("/tools/friend-board")} className={buttonClasses()}>
              {t("signIn")}
            </a>
          </div>
        )}
        {userId && mine && !socialSettled && (
          <p role="status" className="text-small text-muted">
            {t("checking")}
          </p>
        )}
        {userId && mine && socialSettled && (
          <OwnCardForm
            key={userId}
            card={mine.card}
            profile={profile}
            onChanged={(card) => {
              setOwn({ userId, card });
              reload();
            }}
          />
        )}
      </section>
    </div>
  );
}
