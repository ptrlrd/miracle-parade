"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePlayer } from "@/app/components/account/player-store";
import { Notice } from "@/app/components/contribute/shared";
import Modal from "@/app/components/shell/Modal";
import { SHEET_FRAME, SheetClose } from "@/app/components/tools/MarketItemSheet";
import { PartnerLink } from "@/app/components/tools/ScanCredit";
import { useTimedWords } from "@/app/components/tools/scan-words";
import { Button, CopyText, IconTile, Select, Tag, TextInput } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import { ApiError, editorApi } from "@/lib/editor-api";
import { entityHref, type PageLink } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { STALE_POSTS_MS, type OfficialPost, type OfficialPosts as Posts } from "@/lib/planet-scan";
import type { EntityKind } from "@/types/game-data";

const POSTS_UID = /^[0-9]{9}$/;

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "problem"; key: "badUid" | "failed" | "limited" }
  | { kind: "loaded"; uid: string; server: GameServer; found: Posts; at: number };

function PostRow({ post, money }: { post: OfficialPost; money: (amount: number) => string }) {
  const t = useTranslations("marketBoard.officialPosts");
  const fb = useTranslations("friendBoard");
  const locale = useLocale() as Locale;
  const { item } = post;
  const name = item ? localize(item.name, locale) : post.name || t("unnamed");
  const art = item ? { id: item.id, kind: item.kind as EntityKind, ...(item.icon ? { icon: item.icon } : {}) } : null;
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-ctl border border-line-strong bg-paper p-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {art && <IconTile entity={art} size="sm" className="flex-none" />}
        <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">
          {item ? (
            <Link href={entityHref({ kind: item.kind, slug: item.slug } as PageLink)} className="link">
              {name}
            </Link>
          ) : (
            name
          )}
        </span>
        {post.price !== null && (
          <span className="flex-none font-display font-extrabold tabular-nums">{money(post.price)}</span>
        )}
      </div>
      {post.starCode ? (
        <span className="inline-flex [&_button]:min-h-11!">
          <CopyText text={post.starCode} label={fb("copy", { code: post.starCode })} />
        </span>
      ) : (
        <Tag className="self-start bg-tag-warning text-tag-warning-ink">{t("noCode")}</Tag>
      )}
    </li>
  );
}

function Found({ phase, money }: { phase: Extract<Phase, { kind: "loaded" }>; money: (amount: number) => string }) {
  const t = useTranslations("marketBoard.officialPosts");
  const serverName = useTranslations("server.names");
  const { formatFor } = useTimedWords();
  const { found, uid, at } = phase;
  const server = serverName(phase.server);
  if (found.readAt === null) return <Notice>{t("notRead", { server })}</Notice>;
  const read = Math.min(Date.parse(found.readAt), at);
  const ageIn = (word: "officialPosts.read" | "officialPosts.stale") => formatFor(word).relativeTime(read, at);
  return (
    <div className="flex flex-col gap-2.5">
      {found.posts.length > 0 && at - read > STALE_POSTS_MS && <Notice tone="error">{t("stale", { age: ageIn("officialPosts.stale") })}</Notice>}
      {found.posts.length === 0 ? (
        <Notice>{t("none", { uid, server })}</Notice>
      ) : (
        <>
          <p role="status" className="text-small font-bold">
            {t("count", { count: found.posts.length })}
          </p>
          <ul className="flex flex-col gap-2">
            {found.posts.map((post, index) => (
              <PostRow key={index} post={post} money={money} />
            ))}
          </ul>
          {found.posts.some((post) => post.starCode === null) && <p className="text-small">{t("noCodeHint")}</p>}
        </>
      )}
      <p className="text-fine text-muted">{t("read", { age: ageIn("officialPosts.read") })}</p>
    </div>
  );
}

export function OfficialPosts({
  shownServer,
  money,
  onClose,
}: {
  shownServer: GameServer;
  money: (amount: number) => string;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.officialPosts");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const player = usePlayer();
  const [uid, setUid] = useState(player.uid);
  const [server, setServer] = useState<GameServer>(isServer(player.server) ? player.server : shownServer);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const request = useRef(0);

  async function load() {
    const typed = uid.trim();
    if (!POSTS_UID.test(typed)) {
      setPhase({ kind: "problem", key: "badUid" });
      return;
    }
    const mine = ++request.current;
    setPhase({ kind: "loading" });
    try {
      const found = await editorApi.officialPosts(server, typed);
      if (request.current === mine) setPhase({ kind: "loaded", uid: typed, server, found, at: Date.now() });
    } catch (error) {
      if (request.current !== mine) return;
      const limited = error instanceof ApiError && error.status === 429;
      setPhase({ kind: "problem", key: limited ? "limited" : "failed" });
    }
  }

  const loadKnown = useEffectEvent(() => {
    if (POSTS_UID.test(uid)) void load();
  });

  useEffect(() => {
    const timer = window.setTimeout(() => loadKnown(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function clear() {
    request.current += 1;
    setPhase({ kind: "idle" });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (phase.kind !== "loading") void load();
  }

  const looked = phase.kind === "loaded" || (phase.kind === "problem" && phase.key !== "badUid");

  return (
    <Modal onClose={onClose} label={t("title")} className="items-end justify-center sm:items-center sm:p-6">
      <div className={SHEET_FRAME}>
        <header className="flex items-start gap-3 p-3.5 pb-3 sm:p-5 sm:pb-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight">{t("title")}</h2>
            <p className="mt-0.5 text-small text-muted">{t("lead")}</p>
          </div>
          <SheetClose onClose={onClose} />
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
          <form onSubmit={submit} noValidate className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
                {t("uid")}
                <TextInput
                  value={uid}
                  onChange={(event) => {
                    setUid(event.target.value);
                    clear();
                  }}
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-invalid={phase.kind === "problem" && phase.key === "badUid"}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
                {fb("server")}
                <Select
                  value={server}
                  onChange={(event) => {
                    if (isServer(event.target.value)) setServer(event.target.value);
                    clear();
                  }}
                >
                  {SERVERS.map((id) => (
                    <option key={id} value={id}>
                      {serverName(id)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <Button type="submit" disabled={phase.kind === "loading"}>
              {looked ? t("again") : t("button")}
            </Button>
          </form>
          {phase.kind === "loading" && (
            <p role="status" className="text-small text-muted">
              {t("loading")}
            </p>
          )}
          {phase.kind === "problem" && <Notice tone="error">{t(phase.key)}</Notice>}
          {phase.kind === "loaded" && <Found phase={phase} money={money} />}
          <p className="text-fine text-muted">
            {t.rich("credit", { link: (text) => <PartnerLink>{text}</PartnerLink> })}
          </p>
        </div>
      </div>
    </Modal>
  );
}
