"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { PieceSearch, ScanPieces } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex, type PieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Notice } from "@/app/components/contribute/shared";
import { QuantityStepper } from "@/app/components/tools/calculator-parts";
import { IconTile, LeafHeading, TextInput, buttonClasses, iconButtonClasses } from "@/app/components/ui";
import { PIECES_MAX, QTY_MAX, TITLE_MAX, removePiece, setQty, type BlueprintPiece } from "@/lib/blueprints";
import {
  CHECKLIST_CODE_MAX,
  addNamedPiece,
  mergeScan,
  type ChecklistDraft,
  type ChecklistPiece,
} from "@/lib/checklists";
import { cn } from "@/lib/cn";
import { signInHref } from "@/lib/editor-api";
import { artSource } from "@/lib/placeholder-art";

export interface ChecklistEditorProps {
  value: ChecklistDraft;
  invalid?: boolean;
  keepOne?: boolean;
  signInTo: string;
  onTitle: (title: string) => void;
  onCode: (code: string) => void;
  onPieces: (change: (pieces: ChecklistPiece[]) => ChecklistPiece[]) => void;
}

export function ChecklistEditor({
  value,
  invalid = false,
  keepOne = false,
  signInTo,
  onTitle,
  onCode,
  onPieces,
}: ChecklistEditorProps) {
  const t = useTranslations("checklists");
  const tb = useTranslations("blueprints");
  const uid = useId();
  const index = usePieceIndex();
  const [scanned, setScanned] = useState<{ added: number; repeated: number } | null>(null);
  const [tooMany, setTooMany] = useState(false);
  const { pieces } = value;
  const total = pieces.reduce((sum, piece) => sum + piece.qty, 0);
  const nameOf = (ref: string) => index?.get(ref)?.name ?? "";

  function addByName(ref: string) {
    setScanned(null);
    setTooMany(pieces.length >= PIECES_MAX && !pieces.some((piece) => piece.ref === ref));
    onPieces((now) => addNamedPiece(now, ref, nameOf(ref)));
  }

  function addScan(found: BlueprintPiece[]) {
    const { added, repeated, leftOut } = mergeScan(pieces, found, nameOf);
    setScanned({ added, repeated });
    setTooMany(leftOut > 0);
    onPieces((now) => mergeScan(now, found, nameOf).pieces);
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <section aria-labelledby={`${uid}-pieces`} className="flex min-w-0 flex-col gap-3">
        <LeafHeading id={`${uid}-pieces`} title={t("piecesTitle")} className="mb-0" />
        <ScanSlot index={index} signInTo={signInTo} onAdd={addScan} />
        <PieceSearch invalid={invalid} onAdd={addByName} />
        {scanned && <Notice tone="done">{t("scanMerged", scanned)}</Notice>}
        {tooMany && <Notice tone="error">{t("tooManyPieces", { max: PIECES_MAX })}</Notice>}
        {pieces.length === 0 ? (
          <p className="text-fine text-muted">{tb("noPiecesYet")}</p>
        ) : (
          <>
            <p className="text-fine font-bold text-muted tabular-nums">
              {tb("piecesTally", { kinds: pieces.length, total })}
            </p>
            <ul className="flex flex-col">
              {pieces.map((piece) => {
                const entry = index?.get(piece.ref);
                const name = entry?.name || piece.name || t("noName");
                return (
                  <li
                    key={piece.ref}
                    className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line py-2 last:border-b-0"
                  >
                    <IconTile entity={entry ? artSource(entry) : undefined} size="sm" className="flex-none" />
                    <span className="min-w-0 flex-1 basis-32 text-small font-bold [overflow-wrap:anywhere]">
                      {name}
                    </span>
                    <span className="flex flex-none items-center gap-1.5">
                      <QuantityStepper
                        touch
                        value={piece.qty}
                        max={QTY_MAX}
                        onChange={(qty) => onPieces((now) => setQty(now, piece.ref, qty))}
                        labels={{
                          less: t("less", { name }),
                          more: t("more", { name }),
                          amount: t("needed", { name }),
                        }}
                      />
                      <button
                        type="button"
                        disabled={keepOne && pieces.length === 1}
                        aria-label={tb("removePiece", { name })}
                        onClick={() => onPieces((now) => removePiece(now, piece.ref))}
                        className={cn(iconButtonClasses(), "disabled:cursor-not-allowed disabled:opacity-55")}
                      >
                        <X aria-hidden className="size-4" strokeWidth={2.8} />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
          {t("nameLabel")}
          <TextInput
            value={value.title}
            onChange={(event) => onTitle(event.target.value)}
            maxLength={TITLE_MAX}
            autoComplete="off"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
          {t("codeLabel")}
          <TextInput
            value={value.code}
            onChange={(event) => onCode(event.target.value)}
            maxLength={CHECKLIST_CODE_MAX}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-describedby={`${uid}-code`}
          />
          <span id={`${uid}-code`} className="text-fine font-normal text-muted">
            {t("codeHint")}
          </span>
        </label>
      </div>
    </div>
  );
}

function ScanSlot({
  index,
  signInTo,
  onAdd,
}: {
  index: PieceIndex | null;
  signInTo: string;
  onAdd: (pieces: BlueprintPiece[]) => void;
}) {
  const t = useTranslations("checklists");
  const fb = useTranslations("friendBoard");
  const { status } = useAccount({ eager: true });
  if (status === "signedIn") {
    return <ScanPieces pieceIndex={index} hint={t("scanHint")} onAdd={onAdd} onPicture={null} />;
  }
  if (status === "signedOut") {
    return (
      <div className="flex flex-col items-start gap-2 rounded-ctl bg-note p-3">
        <p className="text-small">{t("scanSignIn")}</p>
        <a
          rel="nofollow"
          href={signInHref(signInTo)}
          className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}
        >
          {fb("signIn")}
        </a>
      </div>
    );
  }
  return (
    <p role="status" className="rounded-ctl bg-note p-3 text-small text-muted">
      {status === "unavailable" ? t("scanUnavailable") : fb("checking")}
    </p>
  );
}
