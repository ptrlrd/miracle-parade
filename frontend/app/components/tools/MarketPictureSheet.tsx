"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ImagePlus, X } from "lucide-react";
import { usePictureDrop, usePicturePasteAnywhere } from "@/app/components/PictureDrop";
import { Notice } from "@/app/components/contribute/shared";
import Modal from "@/app/components/shell/Modal";
import { RemoveListing } from "@/app/components/tools/MarketParts";
import { SheetClose } from "@/app/components/tools/MarketItemSheet";
import { Segmented } from "@/app/components/ui/Segmented";
import { Button, IconTile, Select } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { retargetStarCode } from "@/lib/friend-card";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import { ApiError, editorApi } from "@/lib/editor-api";
import {
  checkMarketDraft,
  closestGroup,
  cropArt,
  cropChoices,
  hasDuplicateCrop,
  pictureDraft,
  pictureRows,
  readTwice,
  wantedGroups,
  withCrop,
  type MarketCatalog,
  type MarketDraft,
  type MarketListingFields,
  type PictureRow,
} from "@/lib/market-board";

const PRICE_INPUT =
  "h-11 w-24 min-w-0 rounded-ctl border border-line-strong bg-paper px-2 text-center text-base font-extrabold text-ink tabular-nums placeholder:font-normal placeholder:text-muted hover:border-line-strong";

type Phase = "idle" | "scanning" | "rows";

export function MarketPictureSheet({
  catalog,
  initial,
  ready,
  updating,
  now,
  onSubmit,
  onByHand,
  onRemove,
  removing,
  share,
  onBack,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  ready: boolean;
  updating: boolean;
  now: number | null;
  onSubmit: (listing: MarketListingFields) => Promise<string | null>;
  onByHand: (draft: MarketDraft) => void;
  onRemove: (() => Promise<string | null>) | null;
  removing: boolean;
  share: ReactNode;
  onBack: (() => void) | null;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.share");
  const p = useTranslations("marketBoard.picture");
  const f = useTranslations("marketBoard.form");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const uid = useId();
  const [draft, setDraft] = useState<MarketDraft>(initial);
  const [phase, setPhase] = useState<Phase>("idle");
  const [rows, setRows] = useState<PictureRow[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scanning = useRef(false);
  const draftServer: GameServer | null = isServer(draft.server) ? draft.server : null;

  async function scan(file: File | undefined) {
    if (!file || scanning.current) return;
    setProblem(null);
    if (!file.type.startsWith("image/")) {
      setProblem(p("notPicture"));
      return;
    }
    scanning.current = true;
    setPhase("scanning");
    try {
      const { shrinkPictureResult } = await import("@/app/components/blueprints/BlueprintForm");
      const { data, problem: unfit } = await shrinkPictureResult(file);
      if (!data) {
        setProblem(unfit === "tooBig" ? p("tooBig") : p("failed"));
        setPhase("idle");
        return;
      }
      const found = await editorApi.scanMarketPicture(data, draftServer ?? "");
      if (!found.readable || found.rows.length === 0) {
        setProblem(p("unreadable"));
        setPhase("idle");
        return;
      }
      setRows(pictureRows(found, catalog.crops));
      setPhase("rows");
    } catch (failure) {
      setPhase("idle");
      if (failure instanceof ApiError && failure.status === 503) setProblem(p("off"));
      else if (failure instanceof ApiError && failure.status === 429) setProblem(p("slow"));
      else if (failure instanceof ApiError && failure.status === 422) setProblem(p("notPicture"));
      else setProblem(p("failed"));
    } finally {
      scanning.current = false;
    }
  }

  const picked = (files: File[]) => void scan(files[0]);
  usePicturePasteAnywhere(picked);
  const { over, handlers } = usePictureDrop(picked);

  function patch(at: number, change: Partial<PictureRow>) {
    setRows(rows.map((row, index) => (index === at ? { ...row, ...change } : row)));
  }

  const rowCrop = (row: PictureRow) => catalog.crops.find((crop) => crop.id === row.cropId);
  const wrongPrice = (row: PictureRow) => {
    const crop = rowCrop(row);
    const price = Number(row.price);
    return (
      row.check ||
      !/^\d{1,7}$/.test(row.price.trim()) ||
      (crop !== undefined && (price < crop.min || price > crop.max))
    );
  };

  const groups = useMemo(
    () => (draftServer && now !== null ? wantedGroups(catalog.periods, draftServer, now) : []),
    [catalog.periods, draftServer, now],
  );

  function fail(): string | null {
    if (rows.some((row) => !row.cropId)) return p("needCrop");
    if (hasDuplicateCrop(rows)) return p("duplicateCrop");
    const withPrices = pictureDraft(draft, rows);
    const group = groups[closestGroup(groups, withPrices.prices)] ?? [];
    const check = checkMarketDraft(withPrices, catalog, group, updating ? initial.starCode : null);
    if (check.ok) return null;
    if (check.error === "code" || check.error === "server") return fb(`errors.${check.error}`);
    if (check.error === "wantedMissing") {
      return t("missing", { crops: (check.missing ?? []).map((crop) => crop.name).join(", ") });
    }
    if (check.error === "priceMissing" || check.error === "priceRange") {
      return t(`errors.${check.error}`, {
        name: check.crop?.name ?? "",
        min: check.crop?.min ?? 0,
        max: check.crop?.max ?? 0,
      });
    }
    if (check.error === "empty") return t("errors.empty");
    return t("errors.refused");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (removing || phase !== "rows") return;
    const refused = fail();
    if (refused) {
      setProblem(refused);
      return;
    }
    const withPrices = pictureDraft(draft, rows);
    const group = groups[closestGroup(groups, withPrices.prices)] ?? [];
    const check = checkMarketDraft(withPrices, catalog, group, updating ? initial.starCode : null);
    if (!check.ok) return;
    setBusy(true);
    const failure = await onSubmit(check.listing);
    setBusy(false);
    setProblem(failure);
  }

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  return (
    <Modal onClose={onClose} label={t("title")} className="items-end justify-center sm:items-center sm:p-6">
      <form
        onSubmit={submit}
        noValidate
        className="on-sheet flex h-dvh w-full flex-col bg-sheet text-ink sm:h-auto sm:max-h-[90dvh] sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop"
      >
        <header className="flex flex-none items-start gap-3 px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight">{updating ? t("update") : p("title")}</h2>
            <p className="mt-0.5 text-small text-muted">{p("lead")}</p>
          </div>
          <SheetClose onClose={onClose} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3.5 pb-4 sm:px-5">
          {!ready && (
            <p role="status" className="text-small text-muted">
              {fb("checking")}
            </p>
          )}
          {ready && (
            <>
              <label className={labelClasses}>
                {fb("starCode")}
                <StarCodeInput
                  value={draft.starCode}
                  server={draft.server}
                  onCode={(code, server) => setDraft({ ...draft, starCode: code, server: server ?? draft.server })}
                  required
                  className="h-12 font-display text-lead font-extrabold tracking-wide sm:h-12 sm:text-lead"
                />
              </label>
              <div className={labelClasses}>
                <span className="max-sm:hidden">{fb("server")}</span>
                <Segmented
                  legend={fb("server")}
                  name={`${uid}-server`}
                  value={draft.server}
                  onChange={(server) => setDraft({ ...draft, server, starCode: retargetStarCode(draft.starCode, server) })}
                  options={SERVERS.map((id) => ({ value: id as string, label: serverName(id) }))}
                  className="max-sm:hidden"
                />
                <label className="flex flex-col gap-1 sm:hidden">
                  {fb("server")}
                  <Select
                    value={draft.server}
                    onChange={(event) =>
                      setDraft({ ...draft, server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })
                    }
                    required
                  >
                    <option value="">{fb("chooseServer")}</option>
                    {SERVERS.map((id) => (
                      <option key={id} value={id}>
                        {serverName(id)}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              {phase !== "rows" && (
                <Notice>
                  {p("boardTip")}
                  <span className="mt-0.5 block font-normal">{p("boardTipDetail")}</span>
                </Notice>
              )}
              {phase !== "rows" && (
                <label
                  {...handlers}
                  className={cn(
                    "relative flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-ctl border-2 border-dashed px-4 py-8 text-center transition-colors duration-150 focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus",
                    over ? "border-action bg-panel" : "border-line-strong bg-note",
                    phase === "scanning" && "pointer-events-none opacity-70",
                  )}
                >
                  <ImagePlus aria-hidden className="size-8" strokeWidth={2.4} />
                  <span className="text-lead font-extrabold">
                    {phase === "scanning" ? p("scanning") : p("drop")}
                  </span>
                  <span className="text-small text-muted">{p("dropHint")}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={phase === "scanning"}
                    aria-label={p("choose")}
                    onChange={(event) => {
                      void scan(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
              )}
              {phase === "scanning" && (
                <p role="status" className="sr-only">
                  {p("scanning")}
                </p>
              )}

              {phase === "rows" && (
                <div className="flex flex-col gap-2">
                  <p className="text-small font-bold">{p("found")}</p>
                  <Notice>{p("mistakes")}</Notice>
                  <ul className="flex flex-col gap-2">
                    {rows.map((row, at) => {
                      const crop = rowCrop(row);
                      const wrong = row.cropId !== "" && wrongPrice(row);
                      const name = crop?.name ?? row.name;
                      return (
                        <li
                          key={at}
                          className={cn(
                            "flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-ctl border-2 bg-paper px-2.5 py-2",
                            wrong || !row.cropId ? "border-tag-warning-ink" : "border-line",
                          )}
                        >
                          {crop ? <IconTile entity={cropArt(crop)} size="sm" /> : null}
                          <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">
                            <Select
                              aria-label={p("pickCropFor", { name: row.name })}
                              value={row.cropId}
                              onChange={(event) => setRows(withCrop(rows, at, event.target.value))}
                            >
                              {!row.cropId && <option value="">{p("pickCrop")}</option>}
                              {cropChoices(catalog.crops, rows, at).map((each) => (
                                <option key={each.id} value={each.id}>
                                  {each.name}
                                </option>
                              ))}
                            </Select>
                            {crop && (
                              <span className="block text-fine font-normal text-muted tabular-nums">
                                {crop.min}–{crop.max}
                              </span>
                            )}
                          </span>
                          {row.trend === "up" ? (
                            <ArrowUp aria-label={p("rising")} role="img" className="size-5" strokeWidth={3} />
                          ) : (
                            <ArrowDown aria-label={p("falling")} role="img" className="size-5" strokeWidth={3} />
                          )}
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="off"
                            aria-label={p("priceOf", { name })}
                            aria-invalid={wrong || undefined}
                            value={row.price}
                            onChange={(event) =>
                              patch(at, {
                                price: event.target.value.replace(/\D/g, "").slice(0, 7),
                                check: false,
                              })
                            }
                            className={PRICE_INPUT}
                          />
                          {wrong && <span className="w-full text-fine font-bold">{p("check")}</span>}
                          {readTwice(row) && (
                            <span role="status" className="w-full text-fine font-bold">
                              {p("readTwice")}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <div>
                    <Button
                      variant="quiet"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        setRows([]);
                        setPhase("idle");
                        setProblem(null);
                      }}
                    >
                      <X aria-hidden className="size-4" strokeWidth={3} />
                      {p("another")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
          {updating && share}
        </div>

        <footer className="flex flex-none flex-col gap-2 border-t border-line bg-sheet px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-panel sm:px-5 sm:pb-5">
          {problem && <Notice tone="error">{problem}</Notice>}
          <div className="flex items-center gap-2">
            <Button variant="secondary" disabled={busy} onClick={onBack ?? onClose} className="min-h-12">
              {onBack ? f("back") : t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={busy || removing || !ready || phase !== "rows"}
              className="min-h-12 flex-1"
            >
              {busy ? fb("saving") : updating ? t("update") : t("post")}
            </Button>
          </div>
          <Button
            variant="quiet"
            size="sm"
            disabled={busy}
            onClick={() => onByHand(draft)}
            className="min-h-11! self-center"
          >
            {p("byHand")}
          </Button>
          {updating && <RemoveListing onRemove={onRemove} removing={removing} saving={busy} />}
        </footer>
      </form>
    </Modal>
  );
}
