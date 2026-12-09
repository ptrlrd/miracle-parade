"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { readPlayer } from "@/app/components/account/player-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { Button, Select, Status, Tag, TextInput, buttonClasses } from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isServer } from "@/lib/daily-reset";
import {
  ApiError,
  editorApi,
  signInHref,
  type OwnPlanetShare,
  type PlanetShare,
  type PlanetShareDetail,
} from "@/lib/editor-api";
import { FRIEND_SERVERS, textLength, tidyText } from "@/lib/friend-card";
import {
  PLANETS_PATH,
  PLANET_FILE_TYPES,
  PLANET_NOTE_MAX,
  PLANET_TITLE_MAX,
  checkPlanetShare,
  fileSizeLabel,
  planetFileUrl,
  planetHref,
  type PlanetDraft,
  type PlanetField,
} from "@/lib/planet-share";

const OWN_ERRORS = ["file", "fileType", "fileSize", "title", "titleLong", "planetNoteLong"];

function useDay(): (date: string) => string {
  const format = useFormatter();
  return (date) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
}

function UploadForm({ onSaved }: { onSaved: () => void }) {
  const t = useTranslations("planetGallery");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const serverName = useTranslations("server.names");
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<PlanetDraft>(() => ({ title: "", note: "", server: readPlayer().server }));
  const [file, setFile] = useState<File | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string; field?: PlanetField } | null>(null);

  const set = (field: keyof PlanetDraft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const invalid = (field: PlanetField) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 413) return t("errors.fileSize");
    if (error.status === 503) return t("unavailable");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkPlanetShare(draft, file);
    if (!check.ok || !file) {
      const error = check.ok ? "file" : check.error;
      setNotice({
        tone: "error",
        text: OWN_ERRORS.includes(error) ? t(`errors.${error as "file"}`) : fb(`errors.${error as "link"}`),
        field: check.ok ? "file" : check.field,
      });
      return;
    }
    setBusy(true);
    try {
      await editorApi.uploadPlanetShare(file, { ...check.share, anonymous });
      setNotice({ tone: "done", text: t("saved") });
      setDraft({ ...draft, title: "", note: "" });
      setFile(null);
      if (input.current) input.current.value = "";
      onSaved();
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const counter = (value: string, max: number) => (
    <span className="text-fine font-bold text-muted tabular-nums">
      {textLength(tidyText(value))}/{max}
    </span>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={cn(labelClasses, "sm:col-span-2")}>
          {t("file")}
          <input
            ref={input}
            type="file"
            accept={PLANET_FILE_TYPES.join(",")}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            aria-invalid={invalid("file")}
            aria-describedby={`${uid}-file-hint`}
            className="min-h-11 w-full min-w-0 cursor-pointer rounded-ctl border-2 border-line bg-paper p-1.5 text-small font-normal file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-[10px] file:border-0 file:bg-chip file:px-3 file:font-display file:font-extrabold file:text-ink"
            required
          />
          <span id={`${uid}-file-hint`} className="text-fine font-normal text-muted">
            {file ? `${file.name} · ${fileSizeLabel(file.size)}` : t("fileHint")}
          </span>
        </label>
        <label className={labelClasses}>
          <span className="flex items-baseline justify-between gap-2">
            {t("titleLabel")}
            {counter(draft.title, PLANET_TITLE_MAX)}
          </span>
          <TextInput
            value={draft.title}
            onChange={set("title")}
            maxLength={PLANET_TITLE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("title")}
            required
          />
        </label>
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
        <label className={cn(labelClasses, "sm:col-span-2")}>
          <span className="flex items-baseline justify-between gap-2">
            {fb("note")}
            {counter(draft.note, PLANET_NOTE_MAX)}
          </span>
          <TextInput
            value={draft.note}
            onChange={set("note")}
            maxLength={PLANET_NOTE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("note")}
          />
        </label>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small font-bold">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(event) => setAnonymous(event.target.checked)}
          className="size-5 flex-none accent-[var(--action-deep)]"
        />
        {records("anonymous")}
      </label>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div>
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? t("uploading") : t("upload")}
        </Button>
      </div>
    </form>
  );
}

function Thumb({ share, className }: { share: PlanetShare; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={planetFileUrl(share.id, "thumb")}
      alt=""
      width={share.width}
      height={share.height}
      loading="lazy"
      decoding="async"
      className={cn("aspect-[4/3] w-full rounded-ctl bg-panel object-cover", className)}
    />
  );
}

export function PlanetGallery() {
  const t = useTranslations("planetGallery");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const serverName = useTranslations("server.names");
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;

  const [query, setQuery] = useState({ server: "", stamp: 0 });
  const [loaded, setLoaded] = useState<{ query: typeof query; shares: PlanetShare[] | null } | null>(null);
  const [own, setOwn] = useState<{
    key: string;
    shares: OwnPlanetShare[];
    max: number;
    available: boolean;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const ownKey = `${userId}:${query.stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .planetShares({ server: query.server })
      .then((list) => {
        if (current) setLoaded({ query, shares: list.shares });
      })
      .catch(() => {
        if (current) setLoaded({ query, shares: null });
      });
    return () => {
      current = false;
    };
  }, [query]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myPlanetShares()
      .then((mine) => {
        if (current) setOwn({ key: ownKey, ...mine });
      })
      .catch(() => {
        if (current) setOwn({ key: ownKey, shares: [], max: 0, available: false });
      });
    return () => {
      current = false;
    };
  }, [userId, ownKey]);

  const reload = () => setQuery((current) => ({ ...current, stamp: current.stamp + 1 }));
  const waiting = loaded?.query !== query;
  const shares = loaded?.shares ?? null;
  const mine = userId && own ? own : null;

  async function removeOwn(id: string) {
    try {
      await editorApi.deletePlanetShare(id);
      setFailed(false);
    } catch {
      setFailed(true);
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
          <li>{t("rules.own")}</li>
          <li>{t("rules.review")}</li>
          <li>{t("rules.download")}</li>
          <li>{t("rules.cap")}</li>
        </ul>
      </section>

      <section aria-labelledby={`${uid}-yours`} className="panel flex flex-col gap-3">
        <h2 id={`${uid}-yours`}>{t("share")}</h2>
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{fb("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-[60ch] text-small">{t("signInLead")}</p>
            <a href={signInHref(PLANETS_PATH)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {mine && !mine.available && <p className="text-small">{t("unavailable")}</p>}
        {mine && mine.available && mine.shares.length < mine.max && <UploadForm key={userId} onSaved={reload} />}
        {mine && mine.available && mine.max > 0 && mine.shares.length >= mine.max && (
          <p className="text-small">{t("full", { count: mine.max })}</p>
        )}
        {failed && <Notice tone="error">{t("deleteFailed")}</Notice>}
        {mine && mine.shares.length > 0 && (
          <div>
            <h3 className="text-subhead">{t("mine", { used: mine.shares.length, max: mine.max })}</h3>
            <ul className="mt-1.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {mine.shares.map((share) => (
                <li key={share.id} className="flex min-w-0 flex-col gap-1.5 rounded-ctl border-2 border-line bg-paper p-2">
                  <Thumb share={share} />
                  <span className="min-w-0 text-small font-extrabold break-words">{share.title}</span>
                  <span>
                    {share.status === "pending" ? (
                      <Status kind="updated">{t("waiting")}</Status>
                    ) : (
                      <Status kind="added">{t("approved")}</Status>
                    )}
                  </span>
                  <ConfirmButton
                    label={records("delete")}
                    confirmLabel={fb("deleteYes")}
                    cancelLabel={fb("keep")}
                    onConfirm={() => removeOwn(share.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby={`${uid}-gallery`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={`${uid}-gallery`}>{t("gallery")}</h2>
          {shares && !waiting && (
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("count", { count: shares.length })}
            </span>
          )}
        </div>
        <label className="flex min-w-0 flex-col gap-1 text-fine font-bold sm:max-w-[15rem]">
          {fb("filterServer")}
          <Select value={query.server} onChange={(event) => setQuery({ ...query, server: event.target.value })}>
            <option value="">{fb("allServers")}</option>
            {FRIEND_SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        {!loaded && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !shares && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {fb("unreachable")}
            </p>
            <Button variant="secondary" size="sm" className="min-h-11" onClick={reload}>
              {fb("retry")}
            </Button>
          </div>
        )}
        {shares && shares.length === 0 && !waiting && (
          <p className="rounded-ctl bg-panel px-3 py-5 text-center text-small text-muted">
            {query.server ? t("emptyFiltered") : t("empty")}
          </p>
        )}
        {shares && shares.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn(
              "grid grid-cols-2 gap-2.5 transition-opacity duration-150 lg:grid-cols-3",
              waiting && "opacity-60",
            )}
          >
            {shares.map((share) => (
              <li key={share.id} className="min-w-0">
                <Link
                  href={planetHref(share.id)}
                  className="panel flex h-full min-w-0 flex-col gap-1.5 p-2 transition-colors duration-150 hover:bg-raise"
                >
                  <Thumb share={share} />
                  <span className="min-w-0 text-small leading-tight font-extrabold break-words">{share.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {isServer(share.server) && <Tag>{serverName(share.server)}</Tag>}
                    <span className="text-fine text-muted">{day(share.sharedOn)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function PlanetSharePage({ id }: { id: string }) {
  const t = useTranslations("planetGallery");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const serverName = useTranslations("server.names");
  const day = useDay();
  const router = useRouter();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const admin = me?.role === "admin";
  const [stamp, setStamp] = useState(0);
  const [found, setFound] = useState<{ key: string; share: PlanetShareDetail | null; missing: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const key = `${id}:${me?.id ?? ""}:${stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .planetShare(id)
      .then((share) => {
        if (current) setFound({ key, share, missing: false });
      })
      .catch((error: unknown) => {
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 422);
        if (current) setFound({ key, share: null, missing });
      });
    return () => {
      current = false;
    };
  }, [id, key]);

  async function act(run: () => Promise<unknown>, after: () => void) {
    try {
      await run();
      setFailed(false);
      after();
    } catch {
      setFailed(true);
    }
  }

  const back = (
    <p className="text-small">
      <Link href={PLANETS_PATH} className="link">
        {t("back")}
      </Link>
    </p>
  );
  if (!found || found.key.split(":")[0] !== id) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        <p role="status" className="text-small text-muted">
          {t("loading")}
        </p>
      </div>
    );
  }
  if (!found.share) {
    return (
      <div className="flex flex-col items-start gap-3">
        {back}
        <p role="alert">{found.missing ? t("notFound") : fb("unreachable")}</p>
      </div>
    );
  }
  const share = found.share;
  const leave = () => router.push(PLANETS_PATH);

  return (
    <div className="flex flex-col gap-4">
      {back}
      <header className="flex flex-col gap-1.5">
        <h1 className="text-title break-words">{share.title}</h1>
        <p className="flex flex-wrap items-center gap-1.5 text-fine text-muted">
          {isServer(share.server) && <Tag>{serverName(share.server)}</Tag>}
          <span>
            {t("sharedBy", { name: share.name ?? records("anonymousName"), date: day(share.sharedOn) })}
          </span>
          {share.status === "pending" && <Status kind="updated">{t("waiting")}</Status>}
        </p>
      </header>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={planetFileUrl(share.id, "preview")}
        alt={t("previewAlt", { title: share.title })}
        width={share.width}
        height={share.height}
        decoding="async"
        className="h-auto max-h-[80vh] w-full rounded-ctl bg-panel object-contain"
      />
      {share.note && <p className="max-w-[68ch] break-words">{share.note}</p>}
      <div className="flex flex-col items-start gap-1.5">
        <a href={planetFileUrl(share.id, "original")} download className={cn(buttonClasses(), "min-h-11")}>
          <Download aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
          {t("download")}
        </a>
        <p className="max-w-[60ch] text-fine text-muted">
          {t("downloadNote", {
            size: fileSizeLabel(share.bytes),
            format: share.format.toUpperCase(),
            width: share.width,
            height: share.height,
          })}
        </p>
      </div>
      {failed && <Notice tone="error">{t("deleteFailed")}</Notice>}
      {(share.mine || admin) && (
        <div className="flex flex-wrap items-center gap-2">
          {admin && share.status === "pending" && (
            <Button
              variant="secondary"
              className="min-h-11"
              onClick={() => act(() => editorApi.approvePlanetShare(share.id), () => setStamp(stamp + 1))}
            >
              {t("approve")}
            </Button>
          )}
          {share.mine && (
            <ConfirmButton
              label={records("delete")}
              confirmLabel={fb("deleteYes")}
              cancelLabel={fb("keep")}
              onConfirm={() => act(() => editorApi.deletePlanetShare(share.id), leave)}
            />
          )}
          {admin && !share.mine && (
            <ConfirmButton
              danger
              label={fb("remove")}
              confirmLabel={fb("removeYes")}
              cancelLabel={fb("keep")}
              onConfirm={() => act(() => editorApi.removePlanetShare(share.id), leave)}
            />
          )}
        </div>
      )}
    </div>
  );
}
