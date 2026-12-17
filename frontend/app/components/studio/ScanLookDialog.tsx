"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ImageUp, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { shrinkPictureResult } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Notice } from "@/app/components/contribute/shared";
import { usePictureDrop, usePicturePasteAnywhere } from "@/app/components/PictureDrop";
import { Button, IconTile, buttonClasses } from "@/app/components/ui";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import { cn } from "@/lib/cn";
import { LatestRequest } from "@/lib/latest-request";
import { artSource } from "@/lib/placeholder-art";
import {
  SCAN_PICTURES_MAX,
  SCAN_PICTURE_CHARS_MAX,
  changedCount,
  defaultChecked,
  isUnresolved,
  piecesToWear,
  scanRows,
  swatchesToSet,
  type ScanRow,
} from "@/lib/studio-scan";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

type Problem = "off" | "slow" | "slowVisitor" | "unreadable" | "failed";

function failureKey(failure: unknown, signedIn: boolean): Problem {
  if (!(failure instanceof ApiError)) return "failed";
  if (failure.status === 503) return "off";
  if (failure.status === 429) return signedIn ? "slow" : "slowVisitor";
  if (failure.status === 422) return "unreadable";
  return "failed";
}

interface Picture {
  id: number;
  data: string;
}

export default function ScanLookDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("studio.scan");
  const locale = useLocale();
  const pathname = usePathname();
  const account = useAccount({ eager: true });
  const { manifest, send, announce } = useStudio();
  const { slotLabel, pieceLabel } = useStudioNames();
  const pieceIndex = usePieceIndex();
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; rows: ScanRow[]; unmatched: string[] } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const latest = useRef(new LatestRequest());
  const nextId = useRef(1);
  const answered = useRef(false);
  const picturesRef = useRef<Picture[]>([]);
  const busyRef = useRef(false);

  useEffect(() => {
    picturesRef.current = pictures;
  }, [pictures]);

  useEffect(() => {
    const requests = latest.current;
    return () => requests.cancel();
  }, []);

  function addFiles(files: File[]) {
    if (result || busyRef.current) return;
    setError(null);
    const room = SCAN_PICTURES_MAX - picturesRef.current.length;
    const images = files.filter((file) => file.type.startsWith("image/")).slice(0, Math.max(room, 0));
    if (images.length === 0) {
      setError(t(files.length > 0 && room > 0 ? "notPicture" : "tooMany", { max: SCAN_PICTURES_MAX }));
      return;
    }
    setAdding(true);
    void Promise.all(images.map((file) => shrinkPictureResult(file, SCAN_PICTURE_CHARS_MAX)))
      .then((shrunk) => {
        const added: Picture[] = [];
        for (const one of shrunk) {
          if (one.data === null) setError(t(one.problem));
          else added.push({ id: nextId.current++, data: one.data });
        }
        if (added.length > 0) {
          setPictures((current) => [...current, ...added].slice(0, SCAN_PICTURES_MAX));
        }
      })
      .finally(() => setAdding(false));
  }

  const { over, handlers } = usePictureDrop(addFiles);
  usePicturePasteAnywhere(addFiles);

  async function scan() {
    const sending = picturesRef.current;
    if (busyRef.current || sending.length === 0) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const { id, signal } = latest.current.begin();
    try {
      const found = await editorApi.scanLook(
        sending.map((picture) => picture.data),
        locale,
        signal,
      );
      if (!latest.current.isCurrent(id)) return;
      const rows = scanRows(manifest, found);
      setResult({
        id: found.id,
        rows,
        unmatched: [...new Set(found.unmatched.map((miss) => miss.name).filter(Boolean))],
      });
      setChecked(defaultChecked(rows));
      answered.current = false;
    } catch (failure) {
      if (!latest.current.isCurrent(id)) return;
      setError(t(failureKey(failure, account.status === "signedIn")));
    } finally {
      if (latest.current.isCurrent(id)) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  }

  function report(outcome: "applied" | "dismissed", changed: number) {
    if (!result || answered.current) return;
    answered.current = true;
    void editorApi.scanOutcome(result.id, outcome, changed).catch(() => undefined);
  }

  function close() {
    report("dismissed", 0);
    onClose();
  }

  function startOver() {
    report("dismissed", 0);
    latest.current.cancel();
    busyRef.current = false;
    setBusy(false);
    setResult(null);
    setPictures([]);
    setChecked(new Set());
    setError(null);
  }

  const rows = result?.rows ?? [];
  const wearing = piecesToWear(rows, checked);
  const swatches = swatchesToSet(rows, checked);
  const total = wearing.length + swatches.length;

  function apply() {
    for (const piece of wearing) send({ type: "wear", id: piece.id });
    for (const swatch of swatches) send({ type: "color", key: swatch.key, value: swatch.id });
    announce(t("worn", { count: total }));
    report("applied", changedCount(rows, checked));
    onClose();
  }

  const footer = result ? (
    <>
      <Button type="button" className="min-h-11" disabled={total === 0} onClick={apply}>
        {t("apply")}
      </Button>
      <Button type="button" variant="secondary" className="min-h-11" onClick={startOver}>
        {t("startOver")}
      </Button>
    </>
  ) : (
    <>
      <Button type="button" className="min-h-11" disabled={busy || adding || pictures.length === 0} onClick={() => void scan()}>
        {busy ? t("scanning") : t("scan", { count: pictures.length })}
      </Button>
      <Button type="button" variant="secondary" className="min-h-11" onClick={close}>
        {t("cancel")}
      </Button>
    </>
  );

  function rowName(row: ScanRow): string {
    if (row.kind === "skin") return t("skinTone");
    if (row.kind === "color") return t(row.swatch ? "colorNearest" : "colorUnknown");
    if (row.kind === "set") return t("outfitSet", { name: row.label });
    return row.pieces[0] ? pieceLabel(row.pieces[0]) : row.label;
  }

  function rowDetail(row: ScanRow): string {
    if (isUnresolved(row)) {
      return row.kind === "skin" ? t("skinMissing", { name: row.seen }) : t("pickByHand", { name: row.seen || row.label });
    }
    if (row.kind === "color") return t("howColor");
    if (row.how === "name") return t(row.sure ? "howName" : "howNameClose");
    if (row.how === "icon") return t("howIcon");
    return t("howVisual");
  }

  return (
    <StudioDialog title={t("title")} onClose={close} footer={footer}>
      {account.status === "idle" || account.status === "loading" ? (
        <p role="status" className="text-small text-muted">
          {t("checking")}
        </p>
      ) : account.status === "unavailable" ? (
        <Notice tone="error">{t("off")}</Notice>
      ) : (
        <div className="flex flex-col gap-4">
          {!result && (
            <>
              <section className="flex flex-col gap-2">
                <h3 className="text-small font-bold">{t("howTitle")}</h3>
                <ol className="flex list-decimal flex-col gap-1 pl-5 text-small">
                  <li>{t("step1")}</li>
                  <li>{t("step2")}</li>
                  <li>{t("step3")}</li>
                  <li>{t("step4", { max: SCAN_PICTURES_MAX })}</li>
                </ol>
                <p className="text-fine text-muted">{t("accuracy")}</p>
                <p className="text-fine text-muted">{t("fallback")}</p>
                <p className="text-fine text-muted">{t("privacy")}</p>
              </section>
              <div
                {...handlers}
                className={cn(
                  "flex flex-col gap-2 rounded-ctl border-2 border-dashed p-3 transition-colors duration-150",
                  over ? "border-action bg-panel" : "border-transparent bg-note",
                )}
              >
                <p className="text-fine text-muted">{t("hint")}</p>
                <label
                  className={cn(
                    buttonClasses({ variant: "secondary", size: "sm" }),
                    "relative min-h-11 self-start overflow-hidden focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus",
                    (busy || pictures.length >= SCAN_PICTURES_MAX) && "pointer-events-none opacity-60",
                  )}
                >
                  <ImageUp aria-hidden className="size-4" strokeWidth={2.6} />
                  {t("choose")}
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy || pictures.length >= SCAN_PICTURES_MAX}
                    onChange={(event) => {
                      addFiles([...(event.target.files ?? [])]);
                      event.target.value = "";
                    }}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
                {pictures.length > 0 && (
                  <ul aria-label={t("pictures", { count: pictures.length, max: SCAN_PICTURES_MAX })} className="flex flex-col gap-1">
                    {pictures.map((picture, index) => (
                      <li key={picture.id} className="flex min-h-11 items-center gap-2 rounded-ctl bg-paper px-2.5 text-small">
                        <span className="min-w-0 flex-1 truncate font-bold">{t("pictureName", { number: index + 1 })}</span>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={t("remove", { number: index + 1 })}
                          onClick={() => setPictures((current) => current.filter((one) => one.id !== picture.id))}
                          className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full hover:bg-raise"
                        >
                          <X aria-hidden className="size-4" strokeWidth={2.5} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
          {account.status === "signedOut" && !result && (
            <p className="text-fine text-muted">
              <a
                rel="nofollow"
                href={signInHref(pathname || "/tools/outfit-studio")}
                className="inline-flex min-h-11 items-center font-bold underline"
              >
                {t("signInSave")}
              </a>
            </p>
          )}
          {busy && (
            <p role="status" className="text-fine text-muted">
              {t("wait")}
            </p>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {result && (
            <div className="flex flex-col gap-2">
              <p role="status" className="text-fine font-bold">
                {rows.length === 0 ? t("nothing") : t("found", { count: rows.length })}
              </p>
              {rows.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {rows.map((row) => {
                    const on = checked.has(row.key);
                    const unresolved = isUnresolved(row);
                    const entry = row.pieces[0] ? pieceIndex?.get(row.pieces[0].ref) : undefined;
                    return (
                      <li key={row.key}>
                        <label
                          className={cn(
                            "flex min-h-11 items-center gap-2 rounded-ctl bg-paper px-2.5 py-1 text-small",
                            unresolved && "opacity-70",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={unresolved}
                            onChange={() => {
                              const next = new Set(checked);
                              if (on) next.delete(row.key);
                              else next.add(row.key);
                              setChecked(next);
                            }}
                            className="size-4 flex-none accent-[var(--action)]"
                          />
                          {entry && <IconTile entity={artSource(entry)} size="xs" className="flex-none" />}
                          {row.swatch && (
                            <span
                              aria-hidden
                              className="size-5 flex-none rounded-full border-2 border-ink"
                              style={{ backgroundColor: row.swatch.color }}
                            />
                          )}
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-bold">{rowName(row)}</span>
                            <span className="text-fine text-muted">
                              {row.slots.length > 0 ? `${row.slots.map(slotLabel).join(", ")} · ` : ""}
                              {rowDetail(row)}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {result.unmatched.length > 0 && (
                <p className="text-fine text-muted">{t("unmatched", { names: result.unmatched.join(", ") })}</p>
              )}
              {rows.length > 0 && <p className="text-fine text-muted">{t("keeps")}</p>}
            </div>
          )}
        </div>
      )}
    </StudioDialog>
  );
}
