"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ImageUp } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { shrinkPictureResult } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Notice } from "@/app/components/contribute/shared";
import { usePictureDrop, usePicturePasteAnywhere } from "@/app/components/PictureDrop";
import { Button, IconTile, buttonClasses } from "@/app/components/ui";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import { cn } from "@/lib/cn";
import { artSource } from "@/lib/placeholder-art";
import { checkedRefs, piecesToWear, scanRows, type ScanRow } from "@/lib/studio-scan";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

function failureKey(failure: unknown, signedIn: boolean): "off" | "slow" | "slowVisitor" | "unreadable" | "failed" {
  if (!(failure instanceof ApiError)) return "failed";
  if (failure.status === 503) return "off";
  if (failure.status === 429) return signedIn ? "slow" : "slowVisitor";
  if (failure.status === 422) return "unreadable";
  return "failed";
}

export default function ScanLookDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("studio.scan");
  const locale = useLocale();
  const pathname = usePathname();
  const account = useAccount({ eager: true });
  const { manifest, send, announce } = useStudio();
  const { slotLabel, pieceLabel } = useStudioNames();
  const pieceIndex = usePieceIndex();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ScanRow[] | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  async function scan(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    setRows(null);
    if (!file.type.startsWith("image/")) {
      setError(t("notPicture"));
      return;
    }
    setBusy(true);
    try {
      const shrunk = await shrinkPictureResult(file);
      if (shrunk.problem) {
        setError(t(shrunk.problem));
        return;
      }
      const found = await editorApi.scanOutfit(shrunk.data, locale);
      const next = scanRows(manifest, found.pieces);
      setRows(next);
      setUnmatched(found.unmatched);
      setChecked(checkedRefs(next));
    } catch (failure) {
      setError(t(failureKey(failure, account.status === "signedIn")));
    } finally {
      setBusy(false);
    }
  }

  const { over, handlers } = usePictureDrop((files) => void scan(files[0]));
  usePicturePasteAnywhere((files) => void scan(files[0]));

  const chosen = rows ? piecesToWear(rows, checked) : [];

  function wear() {
    for (const piece of chosen) send({ type: "wear", id: piece.id });
    announce(t("worn", { count: chosen.length }));
    onClose();
  }

  const footer = rows && rows.length > 0 && (
    <>
      <Button type="button" className="min-h-11" disabled={chosen.length === 0} onClick={wear}>
        {t("wear")}
      </Button>
      <Button type="button" variant="secondary" className="min-h-11" onClick={onClose}>
        {t("cancel")}
      </Button>
    </>
  );

  return (
    <StudioDialog title={t("title")} onClose={onClose} footer={footer || undefined}>
      {account.status === "idle" || account.status === "loading" ? (
        <p role="status" className="text-small text-muted">
          {t("checking")}
        </p>
      ) : account.status === "unavailable" ? (
        <Notice tone="error">{t("off")}</Notice>
      ) : (
        <div className="flex flex-col gap-3">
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
                busy && "pointer-events-none opacity-60",
              )}
            >
              <ImageUp aria-hidden className="size-4" strokeWidth={2.6} />
              {busy ? t("scanning") : t("choose")}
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
          </div>
          {account.status === "signedOut" && (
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
          {rows && (
            <div className="flex flex-col gap-2">
              <p role="status" className="text-fine font-bold">
                {rows.length === 0 ? t("nothing") : t("found", { count: rows.length })}
              </p>
              {rows.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {rows.map((row) => {
                    const entry = pieceIndex?.get(row.ref);
                    const name = row.piece ? pieceLabel(row.piece) : (entry?.name ?? row.ref);
                    const on = checked.has(row.ref);
                    return (
                      <li key={row.ref}>
                        <label
                          className={cn(
                            "flex min-h-11 items-center gap-2 rounded-ctl bg-paper px-2.5 py-1 text-small",
                            !row.piece && "opacity-70",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={!row.piece}
                            onChange={() => {
                              const next = new Set(checked);
                              if (on) next.delete(row.ref);
                              else next.add(row.ref);
                              setChecked(next);
                            }}
                            className="size-4 flex-none accent-[var(--action)]"
                          />
                          {entry && <IconTile entity={artSource(entry)} size="xs" className="flex-none" />}
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-bold">{name}</span>
                            <span className="text-fine text-muted">
                              {row.slot ? slotLabel(row.slot) : t("noModel")}
                            </span>
                          </span>
                          {row.piece && !row.sure && <span className="flex-none text-fine text-muted">{t("check")}</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {unmatched.length > 0 && (
                <p className="text-fine text-muted">{t("unmatched", { names: unmatched.join(", ") })}</p>
              )}
              {rows.length > 0 && <p className="text-fine text-muted">{t("replaces")}</p>}
            </div>
          )}
        </div>
      )}
    </StudioDialog>
  );
}
