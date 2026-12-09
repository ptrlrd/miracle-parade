"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { readPlayer } from "@/app/components/account/player-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton, copyText } from "@/app/components/tools/FriendBoard";
import { Segmented } from "@/app/components/tools/MarketParts";
import { Button, Select, Status, Tag, TextInput, buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  EMPTY_POST,
  POST_KINDS,
  POST_TITLE_MAX,
  checkPost,
  draftOfPost,
  type PostDraft,
  type PostKind,
} from "@/lib/code-post";
import { isServer } from "@/lib/daily-reset";
import {
  ApiError,
  editorApi,
  signInHref,
  type CommunityPost,
  type OwnCommunityPost,
} from "@/lib/editor-api";
import { FRIEND_NOTE_MAX, FRIEND_SERVERS, textLength, tidyText } from "@/lib/friend-card";

const COPIED_MS = 2000;
const PATH = "/tools/code-board";

type OwnPosts = Record<PostKind, OwnCommunityPost | null>;

interface Query {
  kind: PostKind;
  server: string;
}

interface Loaded {
  query: Query;
  posts: CommunityPost[] | null;
  limit: number;
}

interface FormNotice {
  tone: "done" | "error";
  text: string;
  field?: keyof PostDraft;
}

function useDay(): (date: string) => string {
  const format = useFormatter();
  return (date) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function CopyPostCode({ code }: { code: string }) {
  const t = useTranslations("codeBoard");
  const fb = useTranslations("friendBoard");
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
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11 max-w-full")}
    >
      {copied ? (
        <Check aria-hidden className="size-4 flex-none" strokeWidth={3} />
      ) : (
        <Copy aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
      )}
      <span className="min-w-0 truncate tracking-wide tabular-nums">{code}</span>
      <span role="status" className={copied ? "text-fine" : "sr-only"}>
        {copied ? fb("copied") : ""}
      </span>
    </button>
  );
}

function startDraft(kind: PostKind, post: OwnCommunityPost | null): PostDraft {
  if (post) return draftOfPost(post);
  if (kind !== "team") return EMPTY_POST;
  const player = readPlayer();
  return { ...EMPTY_POST, starCode: player.starCode, server: player.server };
}

function OwnPostForm({
  kind,
  post,
  onChanged,
}: {
  kind: PostKind;
  post: OwnCommunityPost | null;
  onChanged: (post: OwnCommunityPost | null) => void;
}) {
  const t = useTranslations("codeBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const day = useDay();
  const uid = useId();
  const [draft, setDraft] = useState<PostDraft>(() => startDraft(kind, post));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const set = (field: keyof PostDraft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const invalid = (field: keyof PostDraft) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  function checkText(error: string): string {
    if (error === "title" || error === "titleLong" || error === "invite" || error === "date") {
      return t(`errors.${error}`);
    }
    if (error === "postCode") return t("errors.code");
    return fb(`errors.${error as "code"}`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkPost(kind, draft, today());
    if (!check.ok) {
      setNotice({ tone: "error", text: checkText(check.error), field: check.field });
      return;
    }
    setBusy(true);
    try {
      const saved = await editorApi.saveCommunityPost(check.post);
      setDraft(draftOfPost(saved.post));
      setNotice({ tone: "done", text: t("saved") });
      onChanged(saved.post);
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await editorApi.deleteCommunityPost(kind);
      setDraft(startDraft(kind, null));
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
  const hintClasses = "text-fine font-normal text-muted";

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={cn(labelClasses, "sm:col-span-2")}>
          <span className="flex items-baseline justify-between gap-2">
            {t(`name.${kind}`)}
            {counter(draft.title, POST_TITLE_MAX)}
          </span>
          <TextInput
            value={draft.title}
            onChange={set("title")}
            maxLength={POST_TITLE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("title")}
            required
          />
        </label>
        {kind === "blueprint" && (
          <label className={labelClasses}>
            {t("code")}
            <TextInput
              value={draft.code}
              onChange={set("code")}
              maxLength={60}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalid("code")}
              aria-describedby={`${uid}-code-hint`}
              required
            />
            <span id={`${uid}-code-hint`} className={hintClasses}>
              {t("codeHint")}
            </span>
          </label>
        )}
        {kind === "event" && (
          <>
            <label className={labelClasses}>
              {t("invite")}
              <TextInput
                value={draft.invite}
                onChange={set("invite")}
                maxLength={220}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={invalid("invite")}
                aria-describedby={`${uid}-invite-hint`}
                required
              />
              <span id={`${uid}-invite-hint`} className={hintClasses}>
                {t("inviteHint")}
              </span>
            </label>
            <label className={labelClasses}>
              {t("endsOn")}
              <TextInput
                type="date"
                value={draft.endsOn}
                onChange={set("endsOn")}
                min={today()}
                aria-invalid={invalid("endsOn")}
              />
            </label>
          </>
        )}
        {kind === "team" && (
          <>
            <label className={labelClasses}>
              {fb("server")}
              <Select
                value={isServer(draft.server) ? draft.server : ""}
                onChange={set("server")}
                aria-invalid={invalid("server")}
                required
              >
                <option value="">{fb("chooseServer")}</option>
                {FRIEND_SERVERS.map((server) => (
                  <option key={server} value={server}>
                    {serverName(server)}
                  </option>
                ))}
              </Select>
            </label>
            <label className={labelClasses}>
              {fb("starCode")}
              <TextInput
                value={draft.starCode}
                onChange={set("starCode")}
                maxLength={40}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={invalid("starCode")}
                aria-describedby={`${uid}-star-hint`}
                required
              />
              <span id={`${uid}-star-hint`} className={hintClasses}>
                {fb("starCodeHint")}
              </span>
            </label>
          </>
        )}
        <label className={cn(labelClasses, "sm:col-span-2")}>
          <span className="flex items-baseline justify-between gap-2">
            {fb("note")}
            {counter(draft.note, FRIEND_NOTE_MAX)}
          </span>
          <TextInput
            value={draft.note}
            onChange={set("note")}
            maxLength={FRIEND_NOTE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("note")}
          />
        </label>
      </div>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? fb("saving") : post ? t("update") : t("post")}
        </Button>
        {post && (
          <ConfirmButton
            label={t("delete")}
            confirmLabel={fb("deleteYes")}
            cancelLabel={fb("keep")}
            disabled={busy}
            onConfirm={remove}
          />
        )}
      </div>
      {post && <p className="text-fine text-muted">{t("expires", { date: day(post.expiresOn) })}</p>}
    </form>
  );
}

export function CodeBoard() {
  const t = useTranslations("codeBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";

  const [query, setQuery] = useState<Query>({ kind: "blueprint", server: "" });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [own, setOwn] = useState<{ userId: string; posts: OwnPosts } | null>(null);
  const [removeFailed, setRemoveFailed] = useState(false);
  const kind = query.kind;

  useEffect(() => {
    let current = true;
    editorApi
      .communityPosts({ kind: query.kind, server: query.kind === "team" ? query.server : "" })
      .then((list) => {
        if (current) setLoaded({ query, posts: list.posts, limit: list.limit });
      })
      .catch(() => {
        if (current) setLoaded({ query, posts: null, limit: 0 });
      });
    return () => {
      current = false;
    };
  }, [query]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    const none: OwnPosts = { blueprint: null, event: null, team: null };
    editorApi
      .myCommunityPosts()
      .then((mine) => {
        if (current) setOwn({ userId, posts: { ...none, ...mine.posts } });
      })
      .catch(() => {
        if (current) setOwn({ userId, posts: none });
      });
    return () => {
      current = false;
    };
  }, [userId]);

  const reload = () => setQuery({ ...query });
  const mine = own && own.userId === userId ? own : null;
  const waiting = loaded?.query !== query;
  const posts = loaded?.posts ?? null;
  const shown = posts && loaded?.query.kind === kind ? posts : null;
  const filtered = kind === "team" && Boolean(query.server);

  async function removePost(postId: string) {
    try {
      await editorApi.removeCommunityPost(postId);
      setRemoveFailed(false);
      if (mine && userId && mine.posts[kind]?.id === postId) {
        setOwn({ userId, posts: { ...mine.posts, [kind]: null } });
      }
    } catch {
      setRemoveFailed(true);
    }
    reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${uid}-rules`} className="rounded-ctl bg-note px-3.5 py-3">
        <h2 id={`${uid}-rules`} className="text-lead">
          {fb("rulesTitle")}
        </h2>
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-small">
          <li>{t("rules.one")}</li>
          <li>{t("rules.expires")}</li>
          <li>{t("rules.links")}</li>
          <li>{fb("rules.kind")}</li>
          <li>{t("rules.shown")}</li>
        </ul>
      </section>

      <Segmented
        legend={t("kindLabel")}
        name={`${uid}-kind`}
        value={kind}
        onChange={(next) => setQuery({ kind: next, server: query.server })}
        options={POST_KINDS.map((each) => ({ value: each, label: t(`kinds.${each}`) }))}
        className="sm:max-w-[34rem]"
      />

      <section aria-labelledby={`${uid}-yours`} className="panel flex flex-col gap-3">
        <h2 id={`${uid}-yours`}>{t(`yours.${kind}`)}</h2>
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{fb("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-[60ch] text-small">{t("signInLead")}</p>
            <a href={signInHref(PATH)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {userId && mine && (
          <OwnPostForm
            key={`${userId}:${kind}`}
            kind={kind}
            post={mine.posts[kind]}
            onChanged={(post) => {
              setOwn({ userId, posts: { ...mine.posts, [kind]: post } });
              reload();
            }}
          />
        )}
      </section>

      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={`${uid}-board`}>{t(`kinds.${kind}`)}</h2>
          {shown && (
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("count", { count: shown.length })}
            </span>
          )}
        </div>
        {kind === "team" && (
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold sm:max-w-[15rem]">
            {fb("filterServer")}
            <Select
              value={query.server}
              onChange={(event) => setQuery({ ...query, server: event.target.value })}
            >
              <option value="">{fb("allServers")}</option>
              {FRIEND_SERVERS.map((server) => (
                <option key={server} value={server}>
                  {serverName(server)}
                </option>
              ))}
            </Select>
          </label>
        )}

        {removeFailed && <Notice tone="error">{t("removeFailed")}</Notice>}
        {(!loaded || (waiting && !shown)) && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !posts && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {fb("unreachable")}
            </p>
            <Button variant="secondary" size="sm" className="min-h-11" onClick={reload}>
              {fb("retry")}
            </Button>
          </div>
        )}
        {shown && shown.length === 0 && (
          <p className="text-small text-muted">{filtered ? t("emptyFiltered") : t("empty")}</p>
        )}
        {shown && shown.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn(
              "grid gap-2.5 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3",
              waiting && "opacity-60",
            )}
          >
            {shown.map((post) => (
              <li key={post.id} className="panel flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="min-w-0 text-lead break-words">{post.title}</h3>
                  {mine?.posts[kind]?.id === post.id && <Status kind="added">{fb("mine")}</Status>}
                </div>
                {(post.server || post.endsOn) && (
                  <div className="flex flex-wrap gap-1.5">
                    {isServer(post.server) && <Tag>{serverName(post.server)}</Tag>}
                    {post.endsOn && <Tag>{t("ends", { date: day(post.endsOn) })}</Tag>}
                  </div>
                )}
                {post.note && <p className="text-small break-words">{post.note}</p>}
                {post.link && (
                  <p className="min-w-0 text-small">
                    <a
                      href={post.link}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="link inline-flex min-h-11 max-w-full items-center gap-1.5"
                    >
                      <ExternalLink aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
                      <span className="sr-only">{t("openLink")}</span>
                      <span className="min-w-0 break-all">{post.link}</span>
                    </a>
                  </p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  {(post.code || post.starCode) && <CopyPostCode code={post.code || post.starCode} />}
                  <span className="text-fine text-muted">
                    {fb("posted", { date: day(post.postedOn) })}
                  </span>
                </div>
                {admin && (
                  <div>
                    <ConfirmButton
                      danger
                      label={fb("remove")}
                      confirmLabel={fb("removeYes")}
                      cancelLabel={fb("keep")}
                      onConfirm={() => removePost(post.id)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {shown && loaded && shown.length >= loaded.limit && loaded.limit > 0 && (
          <p className="text-fine text-muted">{t("capped", { count: loaded.limit })}</p>
        )}
      </section>
    </div>
  );
}
