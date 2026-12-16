"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ImagePlus, Minus, Pencil, Plus, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { readPlayer } from "@/app/components/account/player-store";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Notice } from "@/app/components/contribute/shared";
import {
  Button,
  IconTile,
  LeafHeading,
  SectionMark,
  Select,
  Status,
  TextInput,
  buttonClasses,
  chipClasses,
  inputClasses,
} from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import {
  BLUEPRINT_SERVERS,
  BLUEPRINTS_PATH,
  CREATOR_MAX,
  EMPTY_BLUEPRINT,
  IMAGE_QUALITIES,
  NOTE_MAX,
  PIECES_MAX,
  PIECE_KINDS,
  PLACES_MAX,
  QTY_MAX,
  SHARE_PATH,
  STYLES_MAX,
  TITLE_MAX,
  addPiece,
  checkBlueprint,
  draftOfBlueprint,
  fitImage,
  fitsUpload,
  removePiece,
  setQty,
  toggleTag,
  type BlueprintDraft,
  type BlueprintError,
  type BlueprintTags,
  type MyBlueprints,
  type OwnBlueprint,
  type TagGroup,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { isServer } from "@/lib/daily-reset";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import { textLength, tidyText } from "@/lib/friend-card";
import { artSource } from "@/lib/placeholder-art";
import { loadSearchIndex, type PreparedEntry } from "@/lib/search-index";
import { pickItems } from "@/lib/trade";

const PICTURE_TYPES = ["image/webp", "image/jpeg"] as const;

interface FormNotice {
  tone: "done" | "error";
  text: string;
  field?: keyof BlueprintDraft | "picture";
}

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return Object.assign(image, { width: image.naturalWidth, height: image.naturalHeight });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function shrinkPicture(file: File): Promise<string | null> {
  let source: CanvasImageSource & { width: number; height: number };
  try {
    source = await decode(file);
  } catch {
    return null;
  }
  const size = fitImage(source.width, source.height);
  if (size.width === 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(source, 0, 0, size.width, size.height);
  for (const quality of IMAGE_QUALITIES) {
    for (const type of PICTURE_TYPES) {
      const url = canvas.toDataURL(type, quality);
      if (url.startsWith(`data:${type}`) && fitsUpload(url)) return url;
    }
  }
  return null;
}

export function BlueprintShare({ tags }: { tags: BlueprintTags }) {
  return (
    <Suspense fallback={<ShareView tags={tags} edit={null} />}>
      <ShareFromUrl tags={tags} />
    </Suspense>
  );
}

function ShareFromUrl({ tags }: { tags: BlueprintTags }) {
  return <ShareView tags={tags} edit={useSearchParams().get("edit")} />;
}

function ShareView({ tags, edit }: { tags: BlueprintTags; edit: string | null }) {
  const t = useTranslations("blueprints");
  const fb = useTranslations("friendBoard");
  const pathname = usePathname();
  const uid = useId();
  const account = useAccount({ eager: true });
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const [own, setOwn] = useState<{ userId: string; data: MyBlueprints | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myBlueprints()
      .then((data) => {
        if (current) setOwn({ userId, data });
      })
      .catch(() => {
        if (current) setOwn({ userId, data: null });
      });
    return () => {
      current = false;
    };
  }, [userId]);

  const mine = own && own.userId === userId ? own : null;
  const editing = edit && mine?.data ? (mine.data.blueprints.find((each) => each.id === edit) ?? null) : null;
  const full = mine?.data ? mine.data.blueprints.length >= mine.data.max : false;
  const next = edit ? `${pathname}?edit=${encodeURIComponent(edit)}` : pathname;

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${uid}-rules`} className="rounded-ctl bg-note px-3.5 py-3">
        <h2 id={`${uid}-rules`} className="text-lead">
          {t("rulesTitle")}
        </h2>
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-small">
          <li>{t("rules.own")}</li>
          <li>{fb("rules.links")}</li>
          <li>{t("rules.kind")}</li>
          <li>{t("rules.reports")}</li>
          <li>{t("rules.shown")}</li>
        </ul>
      </section>

      <section aria-labelledby={`${uid}-form`} className="panel flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-form`}
          title={account.status === "signedOut" || account.status === "unavailable" ? t("signInToShare") : edit ? t("editTitle") : t("detailsTitle")}
          tone="furniture"
          className="mb-0"
        />
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{t("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{t("signInLead")}</p>
            <a rel="nofollow" href={signInHref(next)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {userId && mine && !mine.data && <p className="text-small">{t("unreachable")}</p>}
        {userId && mine?.data && edit && !editing && (
          <div className="flex flex-col items-start gap-2">
            <Notice tone="error">{t("notYours")}</Notice>
            <Link href={SHARE_PATH} className="link text-small font-bold">
              {t("share")}
            </Link>
          </div>
        )}
        {userId && mine?.data && !edit && full && (
          <Notice tone="error">{t("full", { max: mine.data.max })}</Notice>
        )}
        {userId && mine?.data && (editing || (!edit && !full)) && (
          <BlueprintForm
            key={editing?.id ?? "new"}
            tags={tags}
            existing={editing}
            uploads={mine.data.uploads}
            onSaved={(saved) => {
              const data = mine.data!;
              const others = data.blueprints.filter((each) => each.id !== saved.id);
              setOwn({ userId, data: { ...data, blueprints: [saved, ...others] } });
            }}
          />
        )}
      </section>

      {userId && mine?.data && mine.data.blueprints.length > 0 && (
        <section aria-labelledby={`${uid}-yours`} className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5">
            <SectionMark tone="furniture" className="size-[1.375rem]" />
            <h2 id={`${uid}-yours`} className="text-headline">
              {t("yours")}
            </h2>
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("yoursCount", { count: mine.data.blueprints.length, max: mine.data.max })}
            </span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {mine.data.blueprints.map((each) => (
              <li key={each.id} className="flex min-w-0 items-center gap-2 rounded-ctl bg-panel p-2 pl-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  {each.hidden ? (
                    <span className="truncate font-bold">{each.title}</span>
                  ) : (
                    <Link href={`${BLUEPRINTS_PATH}/${each.id}`} className="link truncate font-bold">
                      {each.title}
                    </Link>
                  )}
                  <span className="text-fine text-muted tabular-nums">
                    {t("likes", { count: each.likes })}
                  </span>
                </span>
                {each.hidden && <Status kind="updated">{t("hiddenShort")}</Status>}
                <Link
                  href={`${SHARE_PATH}?edit=${each.id}`}
                  aria-label={t("editNamed", { title: each.title })}
                  className={cn(buttonClasses({ variant: "quiet", size: "sm" }), "min-h-11 flex-none")}
                >
                  <Pencil aria-hidden className="size-4" strokeWidth={2.6} />
                  <span className="max-sm:sr-only">{t("edit")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TagPicker({
  legend,
  hint,
  groups,
  chosen,
  most,
  invalid,
  onChange,
}: {
  legend: string;
  hint: string;
  groups: readonly TagGroup[];
  chosen: number[];
  most: number;
  invalid: boolean;
  onChange: (chosen: number[]) => void;
}) {
  const uid = useId();
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2"
      aria-describedby={`${uid}-hint`}
      aria-invalid={invalid || undefined}
    >
      <legend className="text-small font-bold">{legend}</legend>
      <p id={`${uid}-hint`} className="-mt-1 text-fine text-muted">
        {hint}
      </p>
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-1.5">
          {group.name && <p className="text-fine font-bold text-muted">{group.name}</p>}
          <div className="flex flex-wrap gap-1.5">
            {group.tags.map((tag) => {
              const pressed = chosen.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onChange(toggleTag(chosen, tag.id, most))}
                  className={cn(chipClasses({ pressed }), "min-h-9 max-w-full")}
                >
                  <span className="min-w-0 truncate">{tag.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

function PieceSearch({ onAdd, invalid }: { onAdd: (ref: string) => void; invalid: boolean }) {
  const t = useTranslations("blueprints");
  const trade = useTranslations("tradeBoard");
  const records = useTranslations("catchRecords");
  const locale = useLocale();
  const uid = useId();
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState<PreparedEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    loadSearchIndex(locale)
      .then((entries) => {
        if (current) setIndex(entries);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [locale]);

  const matches = useMemo(() => (index ? pickItems(index, search, PIECE_KINDS) : []), [index, search]);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
        {t("addPiece")}
        <input
          ref={field}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={records("creaturePlaceholder")}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-controls={`${uid}-matches`}
          className={inputClasses()}
        />
      </label>
      <ul id={`${uid}-matches`} className="flex flex-col gap-1">
        {matches.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => {
                onAdd(entry.id);
                setSearch("");
                field.current?.focus();
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-ctl border-2 border-line bg-chip p-1.5 text-left transition-colors duration-150 hover:border-line-strong"
            >
              <IconTile entity={artSource(entry)} size="xs" className="flex-none" />
              <span className="min-w-0 flex-1 text-small font-bold break-words">{entry.name}</span>
              <Plus aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
            </button>
          </li>
        ))}
      </ul>
      {failed && (
        <p role="status" className="text-fine text-muted">
          {trade("noIndex")}
        </p>
      )}
      {!failed && index && search.trim() && matches.length === 0 && (
        <p role="status" className="text-fine text-muted">
          {trade("noMatch")}
        </p>
      )}
    </div>
  );
}

function startDraft(existing: OwnBlueprint | null): BlueprintDraft {
  if (existing) return draftOfBlueprint(existing);
  const player = readPlayer();
  return { ...EMPTY_BLUEPRINT, server: player.server, creator: player.name };
}

function BlueprintForm({
  tags,
  existing,
  uploads,
  onSaved,
}: {
  tags: BlueprintTags;
  existing: OwnBlueprint | null;
  uploads: boolean;
  onSaved: (saved: OwnBlueprint) => void;
}) {
  const t = useTranslations("blueprints");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const router = useRouter();
  const uid = useId();
  const pieceIndex = usePieceIndex();
  const [draft, setDraft] = useState<BlueprintDraft>(() => startDraft(existing));
  const [picture, setPicture] = useState<{ file: File; preview: string } | null>(null);
  const [busy, setBusy] = useState<"saving" | "uploading" | null>(null);
  const [savedId, setSavedId] = useState<string | null>(existing?.id ?? null);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  useEffect(() => {
    if (!picture) return;
    return () => URL.revokeObjectURL(picture.preview);
  }, [picture]);

  const set = (field: "server" | "title" | "code" | "creator" | "note") => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const invalid = (field: FormNotice["field"]) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function checkText(error: BlueprintError): string {
    if (error === "characters" || error === "mention" || error === "link") return fb(`errors.${error}`);
    return t(`errors.${error}`, { max: QTY_MAX, pieces: PIECES_MAX });
  }

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 404) return t("notYours");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  function choosePicture(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice({ tone: "error", text: t("pictureFailed"), field: "picture" });
      return;
    }
    setPicture({ file, preview: URL.createObjectURL(file) });
    if (notice?.field === "picture") setNotice(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkBlueprint(draft);
    if (!check.ok) {
      setNotice({ tone: "error", text: checkText(check.error), field: check.field });
      return;
    }
    setBusy("saving");
    let saved: OwnBlueprint;
    try {
      saved = savedId
        ? (await editorApi.updateBlueprint(savedId, check.blueprint)).blueprint
        : (await editorApi.shareBlueprint(check.blueprint)).blueprint;
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
      setBusy(null);
      return;
    }
    setSavedId(saved.id);
    onSaved(saved);
    if (picture && uploads) {
      setBusy("uploading");
      const data = await shrinkPicture(picture.file);
      if (!data) {
        setNotice({ tone: "error", text: t("pictureTooBig"), field: "picture" });
        setBusy(null);
        return;
      }
      try {
        saved = (await editorApi.blueprintImage(saved.id, data)).blueprint;
        onSaved(saved);
      } catch (error) {
        const text =
          error instanceof ApiError && error.status === 503 ? t("errors.uploadsOff") : t("pictureUploadFailed");
        setNotice({ tone: "error", text, field: "picture" });
        setBusy(null);
        return;
      }
      setPicture(null);
    }
    setBusy(null);
    if (saved.hidden) {
      setNotice({ tone: "done", text: t("savedHidden") });
      return;
    }
    router.push(`${BLUEPRINTS_PATH}/${saved.id}`);
  }

  const counter = (value: string, max: number) => (
    <span className="text-fine font-bold text-muted tabular-nums">
      {textLength(tidyText(value))}/{max}
    </span>
  );
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hintClasses = "text-fine font-normal text-muted";
  const total = draft.pieces.reduce((sum, piece) => sum + piece.qty, 0);
  const shownPicture = picture?.preview ?? existing?.image?.small ?? null;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {existing?.hidden && <Notice tone="error">{t("hidden")}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClasses}>
          {t("server")}
          <Select
            value={isServer(draft.server) ? draft.server : ""}
            onChange={set("server")}
            aria-invalid={invalid("server")}
            required
          >
            <option value="">{fb("chooseServer")}</option>
            {BLUEPRINT_SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClasses}>
          {t("codeLabel")}
          <TextInput
            value={draft.code}
            onChange={set("code")}
            maxLength={60}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={invalid("code")}
            aria-describedby={`${uid}-code-hint`}
            required
          />
          <span id={`${uid}-code-hint`} className={hintClasses}>
            {t("codeHint")}
          </span>
        </label>
        <label className={labelClasses}>
          <span className="flex items-baseline justify-between gap-2">
            {t("name")}
            {counter(draft.title, TITLE_MAX)}
          </span>
          <TextInput
            value={draft.title}
            onChange={set("title")}
            maxLength={TITLE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("title")}
            required
          />
        </label>
        <label className={labelClasses}>
          <span className="flex items-baseline justify-between gap-2">
            {t("creatorField")}
            {counter(draft.creator, CREATOR_MAX)}
          </span>
          <TextInput
            value={draft.creator}
            onChange={set("creator")}
            maxLength={CREATOR_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("creator")}
            aria-describedby={`${uid}-creator-hint`}
          />
          <span id={`${uid}-creator-hint`} className={hintClasses}>
            {t("creatorHint")}
          </span>
        </label>
      </div>

      {tags.places.length > 0 ? (
        <TagPicker
          legend={t("places")}
          hint={t("placesHint", { count: PLACES_MAX })}
          groups={tags.places}
          chosen={draft.placeTags}
          most={PLACES_MAX}
          invalid={Boolean(invalid("placeTags"))}
          onChange={(placeTags) => setDraft({ ...draft, placeTags })}
        />
      ) : (
        <p className="text-small text-muted">{t("noTags")}</p>
      )}
      {tags.styles.length > 0 && (
        <TagPicker
          legend={t("stylesOptional")}
          hint={t("stylesHint", { count: STYLES_MAX })}
          groups={tags.styles}
          chosen={draft.styleTags}
          most={STYLES_MAX}
          invalid={Boolean(invalid("styleTags"))}
          onChange={(styleTags) => setDraft({ ...draft, styleTags })}
        />
      )}

      <fieldset className="flex min-w-0 flex-col gap-2.5">
        <legend className="text-small font-bold">{t("piecesLabel")}</legend>
        <p className="-mt-1 text-fine text-muted">{t("piecesHint")}</p>
        <PieceSearch
          invalid={Boolean(invalid("pieces"))}
          onAdd={(ref) => setDraft({ ...draft, pieces: addPiece(draft.pieces, ref) })}
        />
        {draft.pieces.length === 0 ? (
          <p className="text-fine text-muted">{t("noPiecesYet")}</p>
        ) : (
          <>
            <p className="text-fine font-bold text-muted tabular-nums">
              {t("piecesTally", { kinds: draft.pieces.length, total })}
            </p>
            <ul className="flex flex-col gap-1.5">
              {draft.pieces.map((piece) => {
                const entry = pieceIndex?.get(piece.ref);
                const name = entry?.name ?? piece.ref;
                return (
                  <li
                    key={piece.ref}
                    className="flex min-w-0 flex-wrap items-center gap-2 rounded-ctl bg-paper p-1.5 pl-2"
                  >
                    <IconTile entity={entry ? artSource(entry) : undefined} size="sm" className="flex-none" />
                    <span className="min-w-0 flex-1 basis-32 text-small font-bold break-words">{name}</span>
                    <span className="flex flex-none items-center gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="size-11 px-0"
                        aria-label={t("fewer", { name })}
                        disabled={piece.qty <= 1}
                        onClick={() => setDraft({ ...draft, pieces: setQty(draft.pieces, piece.ref, piece.qty - 1) })}
                      >
                        <Minus aria-hidden className="size-4" strokeWidth={2.8} />
                      </Button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={QTY_MAX}
                        value={piece.qty}
                        aria-label={t("howMany", { name })}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            pieces: setQty(draft.pieces, piece.ref, Number(event.target.value)),
                          })
                        }
                        className="h-11 w-16 rounded-full border-2 border-line bg-paper text-center text-base font-bold text-ink tabular-nums sm:h-10 sm:text-small"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        className="size-11 px-0"
                        aria-label={t("more", { name })}
                        disabled={piece.qty >= QTY_MAX}
                        onClick={() => setDraft({ ...draft, pieces: setQty(draft.pieces, piece.ref, piece.qty + 1) })}
                      >
                        <Plus aria-hidden className="size-4" strokeWidth={2.8} />
                      </Button>
                      <Button
                        variant="quiet"
                        size="sm"
                        className="size-11 px-0"
                        aria-label={t("removePiece", { name })}
                        onClick={() => setDraft({ ...draft, pieces: removePiece(draft.pieces, piece.ref) })}
                      >
                        <X aria-hidden className="size-4" strokeWidth={2.8} />
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </fieldset>

      <label className={labelClasses}>
        <span className="flex items-baseline justify-between gap-2">
          {fb("note")}
          {counter(draft.note, NOTE_MAX)}
        </span>
        <TextInput
          value={draft.note}
          onChange={set("note")}
          maxLength={NOTE_MAX * 3}
          autoComplete="off"
          aria-invalid={invalid("note")}
        />
      </label>

      {uploads && (
        <div className="flex min-w-0 flex-col gap-2">
          <label className={labelClasses}>
            {t("picture")}
            <span className={hintClasses}>{t("pictureHint")}</span>
            <span
              className={cn(
                buttonClasses({ variant: "secondary" }),
                "relative mt-1 min-h-11 self-start overflow-hidden focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus",
              )}
            >
              <ImagePlus aria-hidden className="size-4" strokeWidth={2.6} />
              {shownPicture ? t("pictureChange") : t("pictureChoose")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-invalid={invalid("picture")}
                onChange={(event) => choosePicture(event.target.files?.[0])}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </span>
          </label>
          {shownPicture && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={shownPicture}
              alt={t("picturePreview")}
              className="aspect-[16/10] w-full max-w-sm rounded-ctl border-[3px] border-snow bg-panel-edge object-cover"
            />
          )}
        </div>
      )}

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy !== null} className="min-h-11">
          {busy === "saving"
            ? fb("saving")
            : busy === "uploading"
              ? t("uploading")
              : savedId
                ? t("saveChanges")
                : t("shareIt")}
        </Button>
        {existing && (
          <Link
            href={`${BLUEPRINTS_PATH}/${existing.id}`}
            className={cn(buttonClasses({ variant: "quiet" }), "min-h-11")}
          >
            {t("cancel")}
          </Link>
        )}
      </div>
    </form>
  );
}
