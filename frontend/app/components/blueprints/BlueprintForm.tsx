"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ImagePlus, Minus, Pencil, Plus, ScanSearch, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { readPlayer } from "@/app/components/account/player-store";
import { PictureDropBox, usePictureDrop } from "@/app/components/PictureDrop";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Notice } from "@/app/components/contribute/shared";
import {
  Button,
  IconTile,
  LeafHeading,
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
  IMAGES_MAX,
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
  IMAGE_CHARS_MAX,
  isBlueprintId,
  removePiece,
  setQty,
  toggleTag,
  type Blueprint,
  type BlueprintDraft,
  type BlueprintError,
  type BlueprintPiece,
  type BlueprintTags,
  type MyBlueprints,
  type OwnBlueprint,
  type PostKind,
  type TagGroup,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { isServer } from "@/lib/daily-reset";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import { textLength, tidyText } from "@/lib/friend-card";
import { artSource } from "@/lib/placeholder-art";
import { loadSearchIndex, type IndexEntry, type PreparedEntry } from "@/lib/search-index";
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

export async function shrinkPictureResult(
  file: File,
  maxChars = IMAGE_CHARS_MAX,
): Promise<{ data: string; problem?: undefined } | { data: null; problem: "unreadablePicture" | "tooBig" }> {
  let source: CanvasImageSource & { width: number; height: number };
  try {
    source = await decode(file);
  } catch {
    return { data: null, problem: "unreadablePicture" };
  }
  const size = fitImage(source.width, source.height);
  if (size.width === 0) return { data: null, problem: "unreadablePicture" };
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return { data: null, problem: "tooBig" };
  context.drawImage(source, 0, 0, size.width, size.height);
  for (const quality of IMAGE_QUALITIES) {
    for (const type of PICTURE_TYPES) {
      const url = canvas.toDataURL(type, quality);
      if (url.startsWith(`data:${type}`) && fitsUpload(url, maxChars)) return { data: url };
    }
  }
  return { data: null, problem: "tooBig" };
}

export async function shrinkPicture(file: File): Promise<string | null> {
  return (await shrinkPictureResult(file)).data;
}

export function BlueprintShare({ tags }: { tags: BlueprintTags }) {
  return (
    <Suspense fallback={<ShareView tags={tags} edit={null} />}>
      <ShareFromUrl tags={tags} />
    </Suspense>
  );
}

function ShareFromUrl({ tags }: { tags: BlueprintTags }) {
  const params = useSearchParams();
  return <ShareView tags={tags} edit={params.get("edit")} remix={params.get("remix")} />;
}

function ShareView({ tags, edit, remix = null }: { tags: BlueprintTags; edit: string | null; remix?: string | null }) {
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
  const listed = mine?.data ? mine.data.blueprints.filter((each) => each.kind !== "outfit") : [];
  const editing = edit ? (listed.find((each) => each.id === edit) ?? null) : null;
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
            remix={edit ? null : remix}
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

      {userId && mine?.data && listed.length > 0 && (
        <section aria-labelledby={`${uid}-yours`} className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5">
            <h2 id={`${uid}-yours`} className="text-headline">
              {t("yours")}
            </h2>
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("yoursCount", { count: mine.data.blueprints.length, max: mine.data.max })}
            </span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {listed.map((each) => (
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

interface ScanFound {
  ref: string;
  qty: number;
  sure: boolean;
}

export function ScanPieces({
  pieceIndex,
  onAdd,
  onPicture,
  kind = "blueprint",
  hint,
  addLabel,
}: {
  pieceIndex: ReturnType<typeof usePieceIndex>;
  onAdd: (pieces: BlueprintPiece[]) => void;
  onPicture: ((file: File) => void) | null;
  kind?: PostKind;
  hint?: string;
  addLabel?: (count: number) => string;
}) {
  const ts = useTranslations("blueprintSocial");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ file: File; screen: string; found: ScanFound[]; unmatched: string[] } | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [pictureUsed, setPictureUsed] = useState(false);
  const { over, handlers } = usePictureDrop((files) => void scan(files[0]));

  async function scan(file: File | undefined) {
    if (!file) return;
    setError(null);
    setResult(null);
    setPictureUsed(false);
    if (!file.type.startsWith("image/")) {
      setError(ts("scanNotPicture"));
      return;
    }
    setBusy(true);
    try {
      const data = await shrinkPicture(file);
      if (!data) {
        setError(ts("scanTooBig"));
        return;
      }
      const found = await editorApi.scanBlueprint(data, locale, kind);
      setResult({ file, screen: found.screen, found: found.pieces, unmatched: found.unmatched });
      setChosen(new Set(found.pieces.map((piece) => piece.ref)));
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 503
          ? ts("scanOff")
          : failure instanceof ApiError && failure.status === 429
            ? ts("scanSlow")
            : ts("scanFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      {...handlers}
      className={cn("flex flex-col gap-2 rounded-ctl border-2 border-dashed p-3 transition-colors duration-150", over ? "border-action bg-panel" : "border-transparent bg-note")}
    >
      <p className="text-small font-bold">{ts("scanTitle")}</p>
      <p className="text-fine text-muted">{hint ?? ts("scanHint")}</p>
      <p className="text-fine text-muted">{ts("scanDropHint")}</p>
      <label
        className={cn(
          buttonClasses({ variant: "secondary", size: "sm" }),
          "relative min-h-11 self-start overflow-hidden focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus",
          busy && "pointer-events-none opacity-60",
        )}
      >
        <ScanSearch aria-hidden className="size-4" strokeWidth={2.6} />
        {busy ? ts("scanning") : ts("scanButton")}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(event) => {
            void scan(event.target.files?.[0]);
            event.target.value = "";
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      {busy && (
        <p role="status" className="text-fine text-muted">
          {ts("scanWait")}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-fine font-bold">
            {result.found.length === 0
              ? ts("scanNothing")
              : ts(result.screen === "list" ? "scanFoundList" : "scanFoundScene", { count: result.found.length })}
          </p>
          {result.found.length > 0 && (
            <ul className="flex flex-col gap-1">
              {result.found.map((piece) => {
                const name = pieceIndex?.get(piece.ref)?.name ?? piece.ref;
                const on = chosen.has(piece.ref);
                return (
                  <li key={piece.ref}>
                    <label className="flex min-h-11 items-center gap-2 rounded-ctl bg-paper px-2.5 text-small">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const next = new Set(chosen);
                          if (on) next.delete(piece.ref);
                          else next.add(piece.ref);
                          setChosen(next);
                        }}
                        className="size-4 accent-[var(--action)]"
                      />
                      <span className="min-w-0 flex-1 truncate font-bold">{name}</span>
                      {!piece.sure && <span className="text-fine text-muted">{ts("scanCheck")}</span>}
                      <span className="flex-none tabular-nums">×{piece.qty}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {result.unmatched.length > 0 && (
            <p className="text-fine text-muted">{ts("scanUnmatched", { names: result.unmatched.join(", ") })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {result.found.length > 0 && (
              <Button
                type="button"
                size="sm"
                className="min-h-11"
                disabled={chosen.size === 0}
                onClick={() => {
                  onAdd(result.found.filter((piece) => chosen.has(piece.ref)).map(({ ref, qty }) => ({ ref, qty })));
                  setResult(null);
                }}
              >
                {addLabel ? addLabel(chosen.size) : ts("scanAdd", { count: chosen.size })}
              </Button>
            )}
            {onPicture && result.screen === "scene" && !pictureUsed && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  onPicture(result.file);
                  setPictureUsed(true);
                }}
              >
                {ts("scanUsePicture")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PieceSearch({
  onAdd,
  invalid,
  kinds = PIECE_KINDS,
  label,
  disabled = false,
  exclude,
  placeholder,
  only,
}: {
  only?: (entry: IndexEntry) => boolean;
  onAdd: (ref: string) => void;
  invalid: boolean;
  kinds?: readonly string[];
  label?: string;
  disabled?: boolean;
  exclude?: readonly string[];
  placeholder?: string;
}) {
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

  const matches = useMemo(
    () => (index ? pickItems(only ? index.filter((item) => only(item.entry)) : index, search, kinds, undefined, exclude) : []),
    [index, search, kinds, exclude, only],
  );

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
        {placeholder ? null : (label ?? t("addPiece"))}
        <input
          aria-label={placeholder ? (label ?? t("addPiece")) : undefined}
          ref={field}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          disabled={disabled}
          placeholder={placeholder ?? records("creaturePlaceholder")}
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
              disabled={disabled}
              onClick={() => {
                onAdd(entry.id);
                setSearch("");
                field.current?.focus();
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-ctl border border-line-strong bg-chip p-1.5 text-left transition-colors duration-150 hover:border-line-strong"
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

function startDraft(existing: OwnBlueprint | null, remix: string | null): BlueprintDraft {
  if (existing) return draftOfBlueprint(existing);
  const player = readPlayer();
  return {
    ...EMPTY_BLUEPRINT,
    server: player.server,
    creator: player.name,
    remixOf: remix && isBlueprintId(remix) ? remix.toLowerCase() : "",
  };
}

interface PendingPicture {
  file: File;
  preview: string;
}

function BlueprintForm({
  tags,
  existing,
  remix,
  uploads,
  imagesMax,
  onSaved,
}: {
  tags: BlueprintTags;
  existing: OwnBlueprint | null;
  remix: string | null;
  uploads: boolean;
  imagesMax: number;
  onSaved: (saved: OwnBlueprint) => void;
}) {
  const ts = useTranslations("blueprintSocial");
  const t = useTranslations("blueprints");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const router = useRouter();
  const uid = useId();
  const pieceIndex = usePieceIndex();
  const [draft, setDraft] = useState<BlueprintDraft>(() => startDraft(existing, remix));
  const [pending, setPending] = useState<PendingPicture[]>([]);
  const [current, setCurrent] = useState<OwnBlueprint | null>(existing);
  const [source, setSource] = useState<Blueprint | null>(null);
  const [busy, setBusy] = useState<"saving" | "uploading" | null>(null);
  const [savedId, setSavedId] = useState<string | null>(existing?.id ?? null);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  useEffect(() => {
    return () => {
      for (const each of pending) URL.revokeObjectURL(each.preview);
    };
  }, [pending]);

  const remixId = draft.remixOf;
  useEffect(() => {
    if (!isBlueprintId(remixId)) return;
    let live = true;
    editorApi
      .blueprint(remixId)
      .then((found) => {
        if (!live) return;
        setSource(found.blueprint);
        if (!existing) {
          setDraft((now) =>
            now.pieces.length === 0 && now.placeTags.length === 0
              ? {
                  ...now,
                  placeTags: [...found.blueprint.placeTags],
                  styleTags: [...found.blueprint.styleTags],
                  pieces: found.blueprint.pieces.map((piece) => ({ ...piece })),
                }
              : now,
          );
        }
      })
      .catch(() => live && setSource(null));
    return () => {
      live = false;
    };
  }, [remixId, existing]);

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

  const kept = current?.images ?? [];
  const room = Math.max(0, imagesMax - kept.length - pending.length);

  function choosePictures(files: File[]) {
    if (files.length === 0) return;
    const chosen = files;
    if (chosen.some((file) => !file.type.startsWith("image/"))) {
      setNotice({ tone: "error", text: t("pictureFailed"), field: "picture" });
      return;
    }
    if (chosen.length > room) {
      setNotice({ tone: "error", text: ts("tooManyPictures", { max: imagesMax }), field: "picture" });
    } else if (notice?.field === "picture") {
      setNotice(null);
    }
    setPending([
      ...pending,
      ...chosen.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) })),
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
    setCurrent(saved);
    onSaved(saved);
    if (pending.length > 0 && uploads) {
      setBusy("uploading");
      const left = [...pending];
      while (left.length > 0) {
        const data = await shrinkPicture(left[0].file);
        if (!data) {
          setPending(left);
          setNotice({ tone: "error", text: t("pictureTooBig"), field: "picture" });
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
              ? t("errors.uploadsOff")
              : error instanceof ApiError && error.status === 422 && error.message
                ? error.message
                : t("pictureUploadFailed");
          setNotice({ tone: "error", text, field: "picture" });
          setBusy(null);
          return;
        }
        left.shift();
      }
      setPending([]);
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

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {existing?.hidden && <Notice tone="error">{t("hidden")}</Notice>}
      {isBlueprintId(draft.remixOf) && (
        <div className="flex flex-wrap items-center gap-2 rounded-ctl bg-note px-3 py-2 text-small">
          <span className="min-w-0 flex-1">
            {source
              ? t.rich("remixOf", {
                  title: () => (
                    <Link href={`${BLUEPRINTS_PATH}/${source.id}`} className="link font-bold">
                      {source.title}
                    </Link>
                  ),
                })
              : ts("remixing")}
          </span>
          <Button type="button" variant="quiet" size="sm" className="min-h-9" onClick={() => setDraft({ ...draft, remixOf: "" })}>
            {ts("notARemix")}
          </Button>
        </div>
      )}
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
        <ScanPieces
          pieceIndex={pieceIndex}
          onAdd={(found) => {
            let next = draft.pieces;
            for (const piece of found) {
              const had = next.find((each) => each.ref === piece.ref);
              next = had ? setQty(next, piece.ref, had.qty + piece.qty) : [...next, piece];
            }
            setDraft({ ...draft, pieces: next });
          }}
          onPicture={
            uploads && room > 0
              ? (file) => setPending((now) => [...now, { file, preview: URL.createObjectURL(file) }])
              : null
          }
        />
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
                        className="h-11 w-16 rounded-ctl border border-line-strong bg-paper text-center text-base font-bold text-ink tabular-nums sm:h-10 sm:text-small"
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
          <div className={labelClasses}>
            {ts("picturesLabel", { max: imagesMax })}
            <span className={hintClasses}>{ts("picturesHint")}</span>
          </div>
          <PictureDropBox onFiles={choosePictures} hint={ts("picturesDropHint")}>
            {(kept.length > 0 || pending.length > 0) && (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {kept.map((image, index) => (
                  <li key={image.small} className="flex min-w-0 flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.small}
                      alt={t("picturePreview")}
                      className="aspect-[16/10] w-full rounded-ctl border border-line bg-panel-edge object-cover"
                    />
                    <span className="flex flex-wrap items-center gap-1">
                      {index === 0 ? (
                        <span className="rounded-ctl bg-raise px-2 text-fine font-extrabold text-ink">{ts("cover")}</span>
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
                      alt={t("picturePreview")}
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
                {kept.length + pending.length > 0 ? ts("addPictures") : t("pictureChoose")}
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  aria-invalid={invalid("picture")}
                  onChange={(event) => {
                    choosePictures([...(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            )}
          </PictureDropBox>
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
