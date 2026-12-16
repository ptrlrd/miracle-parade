"use client";

import {
  Suspense,
  useEffect,
  useId,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ImagePlus, Pencil, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { PieceSearch, ScanPieces, shrinkPicture } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { readCharacter, setCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { Notice } from "@/app/components/contribute/shared";
import { Button, IconTile, LeafHeading, SectionMark, Status, TextInput, buttonClasses, inputClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  BLUEPRINTS_PATH,
  IMAGES_MAX,
  NOTE_MAX,
  OUTFIT_PIECES_MAX,
  OUTFIT_SHARE_PATH,
  TITLE_MAX,
  checkOutfit,
  lookCodeFrom,
  type MyBlueprints,
  type OutfitError,
  type OwnBlueprint,
} from "@/lib/blueprints";
import { STUDIO_PATH } from "@/lib/character";
import { cn } from "@/lib/cn";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import { textLength, tidyText } from "@/lib/friend-card";
import { characterForPost } from "@/lib/outfit-post";
import { artSource } from "@/lib/placeholder-art";

const OUTFIT_KINDS = ["clothing"] as const;

interface PendingPicture {
  file: File;
  preview: string;
}

interface FormNotice {
  tone: "done" | "error";
  text: string;
  field?: "title" | "note" | "look" | "pieces" | "picture";
}

interface Posted {
  id: string;
  hidden: boolean;
  character: boolean;
}

export function OutfitShare() {
  return (
    <Suspense fallback={<ShareView edit={null} look="" />}>
      <ShareFromUrl />
    </Suspense>
  );
}

function ShareFromUrl() {
  const params = useSearchParams();
  return <ShareView edit={params.get("edit")} look={lookCodeFrom(params.get("look"))} />;
}

function ShareView({ edit, look }: { edit: string | null; look: string }) {
  const t = useTranslations("outfitPosts");
  const tb = useTranslations("blueprints");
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
  const outfits = mine?.data ? mine.data.blueprints.filter((each) => each.kind === "outfit") : [];
  const editing = edit ? (outfits.find((each) => each.id === edit) ?? null) : null;
  const full = mine?.data ? mine.data.blueprints.length >= mine.data.max : false;
  const next = edit
    ? `${pathname}?edit=${encodeURIComponent(edit)}`
    : look
      ? `${pathname}?look=${encodeURIComponent(look)}`
      : pathname;
  const signedOut = account.status === "signedOut" || account.status === "unavailable";

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${uid}-rules`} className="rounded-ctl bg-note px-3.5 py-3">
        <h2 id={`${uid}-rules`} className="text-lead">
          {tb("rulesTitle")}
        </h2>
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-small">
          <li>{t("rules.own")}</li>
          <li>{fb("rules.links")}</li>
          <li>{t("rules.kind")}</li>
          <li>{t("rules.reports")}</li>
        </ul>
      </section>

      <section aria-labelledby={`${uid}-form`} className="panel flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-form`}
          title={signedOut ? t("signInToShare") : edit ? t("editTitle") : t("detailsTitle")}
          tone="furniture"
          className="mb-0"
        />
        {(account.status === "idle" || account.status === "loading" || (userId && !mine)) && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{tb("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{t("signInLead")}</p>
            <a rel="nofollow" href={signInHref(next)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {userId && mine && !mine.data && <p className="text-small">{tb("unreachable")}</p>}
        {userId && mine?.data && edit && !editing && (
          <div className="flex flex-col items-start gap-2">
            <Notice tone="error">{t("notYours")}</Notice>
            <Link href={OUTFIT_SHARE_PATH} className="link text-small font-bold">
              {t("share")}
            </Link>
          </div>
        )}
        {userId && mine?.data && !edit && full && <Notice tone="error">{t("full", { max: mine.data.max })}</Notice>}
        {userId && mine?.data && (editing || (!edit && !full)) && (
          <OutfitForm
            key={editing?.id ?? "new"}
            existing={editing}
            startLook={look}
            uploads={mine.data.uploads}
            imagesMax={mine.data.imagesMax ?? IMAGES_MAX}
            onSaved={(saved) => {
              const data = mine.data!;
              const others = data.blueprints.filter((each) => each.id !== saved.id);
              setOwn({ userId, data: { ...data, blueprints: [saved, ...others] } });
            }}
          />
        )}
      </section>

      {userId && outfits.length > 0 && (
        <section aria-labelledby={`${uid}-yours`} className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5">
            <SectionMark tone="furniture" className="size-[1.375rem]" />
            <h2 id={`${uid}-yours`} className="text-headline">
              {t("yours")}
            </h2>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {outfits.map((each) => (
              <li key={each.id} className="flex min-w-0 items-center gap-2 rounded-ctl bg-panel p-2 pl-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  {each.hidden ? (
                    <span className="truncate font-bold">{each.title}</span>
                  ) : (
                    <Link href={`${BLUEPRINTS_PATH}/${each.id}`} className="link truncate font-bold">
                      {each.title}
                    </Link>
                  )}
                  <span className="text-fine text-muted tabular-nums">{tb("likes", { count: each.likes })}</span>
                </span>
                {each.hidden && <Status kind="updated">{tb("hiddenShort")}</Status>}
                <Link
                  href={`${OUTFIT_SHARE_PATH}?edit=${each.id}`}
                  rel="nofollow"
                  aria-label={tb("editNamed", { title: each.title })}
                  className={cn(buttonClasses({ variant: "quiet", size: "sm" }), "min-h-11 flex-none")}
                >
                  <Pencil aria-hidden className="size-4" strokeWidth={2.6} />
                  <span className="max-sm:sr-only">{tb("edit")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function imagesFrom(files: FileList | null | undefined): File[] {
  return files ? [...files].filter((file) => file.type.startsWith("image/")) : [];
}

function PictureDrop({
  onFiles,
  hint,
  children,
}: {
  onFiles: (files: File[]) => void;
  hint: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    const files = imagesFrom(event.dataTransfer.files);
    if (files.length > 0) onFiles(files);
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    const files = imagesFrom(event.clipboardData.files);
    if (files.length === 0) return;
    event.preventDefault();
    onFiles(files);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      onPaste={paste}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-ctl border-2 border-dashed p-3 transition-colors duration-150",
        over ? "border-action bg-note" : "border-line",
      )}
    >
      {children}
      <p className="text-fine text-muted">{hint}</p>
    </div>
  );
}

function LookCard({ code }: { code: string }) {
  const t = useTranslations("outfitPosts");
  const [found, setFound] = useState<{ code: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!code) return;
    let current = true;
    editorApi
      .studioCard(code)
      .then((answer) => {
        if (current) setFound({ code, url: answer.card.url });
      })
      .catch(() => {
        if (current) setFound({ code, url: null });
      });
    return () => {
      current = false;
    };
  }, [code]);

  if (!code || found?.code !== code) return null;
  if (!found.url) return <p className="text-fine text-muted">{t("lookNoCard")}</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={found.url}
      alt={t("lookCardAlt")}
      width={1200}
      height={630}
      loading="lazy"
      decoding="async"
      className="w-full max-w-md rounded-ctl border-[3px] border-snow bg-panel-edge"
    />
  );
}

function OutfitForm({
  existing,
  startLook,
  uploads,
  imagesMax,
  onSaved,
}: {
  existing: OwnBlueprint | null;
  startLook: string;
  uploads: boolean;
  imagesMax: number;
  onSaved: (saved: OwnBlueprint) => void;
}) {
  const t = useTranslations("outfitPosts");
  const tb = useTranslations("blueprints");
  const ts = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const pieceIndex = usePieceIndex();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [look, setLook] = useState(existing?.look || startLook);
  const [pieces, setPieces] = useState<string[]>(() => (existing?.pieces ?? []).map((piece) => piece.ref));
  const [pending, setPending] = useState<PendingPicture[]>([]);
  const [current, setCurrent] = useState<OwnBlueprint | null>(existing);
  const [savedId, setSavedId] = useState<string | null>(existing?.id ?? null);
  const [busy, setBusy] = useState<"saving" | "uploading" | null>(null);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [asCharacter, setAsCharacter] = useState(true);
  const [posted, setPosted] = useState<Posted | null>(null);
  const manifestSource = useCharacterManifest(asCharacter);
  const manifest = manifestSource.status === "ready" ? manifestSource.manifest : null;

  useEffect(() => {
    return () => {
      for (const each of pending) URL.revokeObjectURL(each.preview);
    };
  }, [pending]);

  const lookCode = lookCodeFrom(look);
  const kept = current?.images ?? [];
  const room = Math.max(0, imagesMax - kept.length - pending.length);
  const invalid = (field: FormNotice["field"]) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function checkText(error: OutfitError): string {
    if (error === "characters" || error === "mention" || error === "link") return fb(`errors.${error}`);
    return t(`errors.${error}`, { max: OUTFIT_PIECES_MAX });
  }

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 404) return t("notYours");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  function addPieces(refs: readonly string[]) {
    setPieces((now) => [...new Set([...now, ...refs])].slice(0, OUTFIT_PIECES_MAX));
    if (notice?.field === "pieces") setNotice(null);
  }

  function choosePictures(files: File[]) {
    if (files.length === 0) return;
    if (files.length > room) {
      setNotice({ tone: "error", text: t("tooManyPictures", { max: imagesMax }), field: "picture" });
    } else if (notice?.field === "picture") {
      setNotice(null);
    }
    setPending((now) => [
      ...now,
      ...files.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) })),
    ]);
  }

  async function arrange(order: number[]) {
    if (!current) return;
    setBusy("uploading");
    try {
      const saved = (await editorApi.arrangeBlueprintImages(current.id, order)).blueprint;
      setCurrent(saved);
      onSaved(saved);
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error), field: "picture" });
    } finally {
      setBusy(null);
    }
  }

  function dress(saved: OwnBlueprint): boolean {
    if (!asCharacter || !manifest) return false;
    const next = characterForPost(manifest, readCharacter(), saved);
    if (!next) return false;
    setCharacter(next);
    return true;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkOutfit({ title, note, look, pieces });
    if (!check.ok) {
      setNotice({ tone: "error", text: checkText(check.error), field: check.field });
      return;
    }
    setBusy("saving");
    let saved: OwnBlueprint;
    try {
      saved = savedId
        ? (await editorApi.updateBlueprint(savedId, check.outfit)).blueprint
        : (await editorApi.shareBlueprint(check.outfit)).blueprint;
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
      setBusy(null);
      return;
    }
    setSavedId(saved.id);
    setCurrent(saved);
    onSaved(saved);
    const character = dress(saved);
    if (pending.length > 0 && uploads) {
      setBusy("uploading");
      const left = [...pending];
      while (left.length > 0) {
        const data = await shrinkPicture(left[0].file);
        if (!data) {
          setPending(left);
          setNotice({ tone: "error", text: tb("pictureTooBig"), field: "picture" });
          setBusy(null);
          return;
        }
        try {
          saved = (await editorApi.blueprintImage(saved.id, data)).blueprint;
          setCurrent(saved);
          onSaved(saved);
        } catch (error) {
          setPending(left);
          const text =
            error instanceof ApiError && error.status === 503
              ? tb("errors.uploadsOff")
              : error instanceof ApiError && error.status === 422 && error.message
                ? error.message
                : tb("pictureUploadFailed");
          setNotice({ tone: "error", text, field: "picture" });
          setBusy(null);
          return;
        }
        left.shift();
      }
      setPending([]);
    }
    setBusy(null);
    setNotice(null);
    setPosted({ id: saved.id, hidden: saved.hidden, character });
  }

  const counter = (value: string, max: number) => (
    <span className="text-fine font-bold text-muted tabular-nums">
      {textLength(tidyText(value))}/{max}
    </span>
  );
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hintClasses = "text-fine font-normal text-muted";

  if (posted) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Notice tone="done">{posted.hidden ? tb("savedHidden") : t("posted")}</Notice>
        {posted.character && <p className="max-w-measure text-small">{t("characterSaved")}</p>}
        {asCharacter && !posted.character && (
          <p className="max-w-measure text-small text-muted">{t("characterSkipped")}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {!posted.hidden && (
            <Link href={`${BLUEPRINTS_PATH}/${posted.id}`} className={buttonClasses()}>
              {t("viewPost")}
            </Link>
          )}
          <Link href={STUDIO_PATH} className={buttonClasses({ variant: "secondary" })}>
            {t("openStudio")}
          </Link>
          <Button type="button" variant="quiet" onClick={() => setPosted(null)}>
            {t("keepEditing")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <label className={labelClasses}>
        <span className="flex items-baseline justify-between gap-2">
          {t("titleLabel")}
          {counter(title, TITLE_MAX)}
        </span>
        <TextInput
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("titlePlaceholder")}
          aria-invalid={invalid("title")}
          autoComplete="off"
        />
      </label>

      <label className={labelClasses}>
        <span className="flex items-baseline justify-between gap-2">
          {t("noteLabel")}
          {counter(note, NOTE_MAX)}
        </span>
        <textarea
          value={note}
          rows={3}
          onChange={(event) => setNote(event.target.value)}
          aria-invalid={invalid("note")}
          className={cn(inputClasses(), "h-auto min-h-24 resize-y py-2.5")}
        />
      </label>

      <div className="flex min-w-0 flex-col gap-2">
        <label className={labelClasses}>
          {t("lookLabel")}
          <span className={hintClasses}>{t("lookHint")}</span>
          <TextInput
            value={look}
            onChange={(event) => setLook(event.target.value)}
            placeholder={t("lookPlaceholder")}
            aria-invalid={invalid("look")}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {look.trim() && !lookCode && <p className="text-fine font-bold text-danger">{t("errors.look")}</p>}
        <LookCard code={lookCode} />
        <Link href={STUDIO_PATH} className="link self-start text-fine font-bold">
          {t("makeLook")}
        </Link>
      </div>

      {uploads && (
        <div className="flex min-w-0 flex-col gap-2">
          <div className={labelClasses}>
            {ts("picturesLabel", { max: imagesMax })}
            <span className={hintClasses}>{t("picturesHint")}</span>
          </div>
          <PictureDrop onFiles={choosePictures} hint={t("dropHint")}>
            {(kept.length > 0 || pending.length > 0) && (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {kept.map((image, index) => (
                  <li key={image.small} className="flex min-w-0 flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.small}
                      alt={tb("picturePreview")}
                      className="aspect-[16/10] w-full rounded-ctl border-[3px] border-snow bg-panel-edge object-cover"
                    />
                    <span className="flex flex-wrap items-center gap-1">
                      {index === 0 ? (
                        <span className="rounded-full bg-tile-green px-2 text-fine font-extrabold text-ink">
                          {ts("cover")}
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          className="min-h-9"
                          disabled={busy !== null}
                          onClick={() => arrange([index, ...kept.map((_, at) => at).filter((at) => at !== index)])}
                        >
                          {ts("makeCover")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        className="min-h-9"
                        disabled={busy !== null}
                        aria-label={ts("removePicture", { number: index + 1 })}
                        onClick={() => arrange(kept.map((_, at) => at).filter((at) => at !== index))}
                      >
                        <X aria-hidden className="size-4" strokeWidth={2.6} />
                      </Button>
                    </span>
                  </li>
                ))}
                {pending.map((each, index) => (
                  <li key={each.preview} className="flex min-w-0 flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={each.preview}
                      alt={tb("picturePreview")}
                      className="aspect-[16/10] w-full rounded-ctl border-[3px] border-dashed border-line bg-panel-edge object-cover"
                    />
                    <span className="flex flex-wrap items-center gap-1">
                      <span className="text-fine text-muted">{ts("notUploaded")}</span>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        className="min-h-9"
                        aria-label={ts("removePicture", { number: kept.length + index + 1 })}
                        onClick={() => setPending(pending.filter((other) => other !== each))}
                      >
                        <X aria-hidden className="size-4" strokeWidth={2.6} />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {room > 0 && (
              <label
                className={cn(
                  buttonClasses({ variant: "secondary" }),
                  "relative min-h-11 self-start overflow-hidden focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus",
                )}
              >
                <ImagePlus aria-hidden className="size-4" strokeWidth={2.6} />
                {kept.length + pending.length > 0 ? ts("addPictures") : tb("pictureChoose")}
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  aria-invalid={invalid("picture")}
                  onChange={(event) => {
                    choosePictures(imagesFrom(event.target.files));
                    event.target.value = "";
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            )}
          </PictureDrop>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-2">
        <div className={labelClasses}>
          {t("piecesLabel", { count: pieces.length, max: OUTFIT_PIECES_MAX })}
          <span className={hintClasses}>{t("piecesHint")}</span>
        </div>
        <ScanPieces
          kind="outfit"
          hint={t("scanHint")}
          pieceIndex={pieceIndex}
          onAdd={(found) => addPieces(found.map((piece) => piece.ref))}
          onPicture={
            uploads && room > 0
              ? (file) => choosePictures([file])
              : null
          }
        />
        <PieceSearch
          kinds={OUTFIT_KINDS}
          label={t("addPiece")}
          invalid={invalid("pieces") === true}
          onAdd={(ref) => addPieces([ref])}
        />
        {pieces.length > 0 && (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-2">
            {pieces.map((ref) => {
              const entry = pieceIndex?.get(ref);
              const name = entry?.name ?? tb("unknownPiece");
              return (
                <li key={ref} className="flex min-w-0 items-center gap-2 rounded-ctl bg-panel p-1.5">
                  {entry && <IconTile entity={artSource(entry)} size="xs" className="flex-none" />}
                  <span className="min-w-0 flex-1 text-small font-bold break-words">{name}</span>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    className="min-h-11 flex-none"
                    aria-label={t("removePiece", { name })}
                    onClick={() => setPieces(pieces.filter((other) => other !== ref))}
                  >
                    <X aria-hidden className="size-4" strokeWidth={2.6} />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <label className="flex min-h-11 items-start gap-2.5 rounded-ctl bg-note px-3 py-2.5 text-small">
        <input
          type="checkbox"
          checked={asCharacter}
          onChange={(event) => setAsCharacter(event.target.checked)}
          className="mt-0.5 size-4 flex-none accent-[var(--action)]"
        />
        <span className="flex min-w-0 flex-col">
          <span className="font-bold">{t("asCharacter")}</span>
          <span className={hintClasses}>{t("asCharacterHint")}</span>
        </span>
      </label>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" disabled={busy !== null}>
          {busy === "uploading" ? tb("uploading") : busy === "saving" ? fb("saving") : savedId ? tb("saveChanges") : t("post")}
        </Button>
      </div>
    </form>
  );
}
