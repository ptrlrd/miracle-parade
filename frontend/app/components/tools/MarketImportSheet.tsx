"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { usePlayer } from "@/app/components/account/player-store";
import { setPlanetName, usePlanetName } from "@/app/components/planet/my-planet";
import { Notice } from "@/app/components/contribute/shared";
import Modal from "@/app/components/shell/Modal";
import { SheetClose } from "@/app/components/tools/MarketItemSheet";
import { Button, TextInput } from "@/app/components/ui";
import { ImportNotice, useImportRunner } from "@/app/components/ui/UidImport";
import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { isServer, type GameServer } from "@/lib/daily-reset";
import { importOutcome, marketFromPreview, type ImportField, type ImportOutcome } from "@/lib/uid-import";
import { starCodeError } from "@/lib/friend-card";
import type { MarketCatalog, MarketDraft } from "@/lib/market-board";

export function MarketImportSheet({
  catalog,
  initial,
  updating,
  pending,
  share,
  onBack,
  onImported,
  onByHand,
  onPicture,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  updating: boolean;
  pending: boolean;
  share: ReactNode;
  onBack: (() => void) | null;
  onImported: (
    draft: MarketDraft,
    outcome: ImportOutcome,
    before: MarketDraft,
    codeServer: GameServer | null,
  ) => void;
  onByHand: (draft: MarketDraft) => void;
  onPicture: (draft: MarketDraft) => void;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.share");
  const m = useTranslations("marketBoard.import");
  const f = useTranslations("marketBoard.form");
  const fb = useTranslations("friendBoard");
  const player = usePlayer();
  const planet = usePlanetName();
  const [typedUid, setTypedUid] = useState(player.uid);
  const [starCode, setStarCode] = useState(initial.starCode || player.starCode);
  const [server, setServer] = useState(initial.server || player.server);
  const [codeProblem, setCodeProblem] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const start: MarketDraft = { ...initial, starCode, server };

  const { phase, run, cancel } = useImportRunner({
    onBusy: setRunning,
    onImport: (preview) => {
      const filled = marketFromPreview(start, preview, catalog);
      const hadPlanet = planet;
      if (filled.planet && !planet) setPlanetName(filled.planet);
      const keptPlanet = Boolean(planet);
      const uses: ImportField[] = keptPlanet
        ? ["name", "server", "prices"]
        : ["name", "planet", "server", "prices"];
      const outcome = importOutcome(preview, uses, {
        left: filled.left,
        leftBy: filled.leftBy,
        listing: {
          name: filled.draft.name,
          server: isServer(filled.draft.server) ? filled.draft.server : "",
        },
        undo: () => setPlanetName(hadPlanet),
      });
      onImported(filled.draft, outcome, initial, filled.codeServer);
      return outcome;
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || running) return;
    const chosen = isServer(server) ? server : null;
    const error = starCodeError(starCode, chosen);
    if (error) {
      setCodeProblem(fb(`errors.${error}`));
      return;
    }
    setCodeProblem(null);
    void run(typedUid);
  }

  const carried = (): MarketDraft => ({
    ...initial,
    starCode: starCodeError(starCode, isServer(server) ? server : null) ? initial.starCode : starCode,
    server,
  });

  return (
    <Modal onClose={onClose} label={m("title")} className="items-end justify-center sm:items-center sm:p-6">
      <form
        onSubmit={submit}
        noValidate
        className="on-sheet flex h-dvh w-full flex-col bg-sheet text-ink sm:h-auto sm:max-h-[90dvh] sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop"
      >
        <header className="flex flex-none items-start gap-3 px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight">{updating ? t("update") : m("title")}</h2>
            <p className="mt-0.5 text-small text-muted">{m("lead")}</p>
          </div>
          <SheetClose onClose={onClose} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3.5 pb-4 sm:px-5">
          {pending && (
            <p role="status" className="text-small text-muted">
              {m("checking")}
            </p>
          )}
          <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
            {m("uid")}
            <TextInput
              value={typedUid}
              onChange={(event) => setTypedUid(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="next"
              disabled={pending}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
            {fb("starCode")}
            <StarCodeInput
              value={starCode}
              server={server}
              onCode={(code, next) => {
                setStarCode(code);
                if (next) setServer(next);
                setCodeProblem(null);
              }}
              enterKeyHint="go"
              disabled={pending}
              aria-invalid={codeProblem !== null}
              className="h-12 font-display text-lead font-extrabold tracking-wide sm:h-12 sm:text-lead"
            />
            <span className="text-fine font-normal text-muted">{fb("starCodeHint")}</span>
          </label>
          {codeProblem && <Notice tone="error">{codeProblem}</Notice>}
          <ImportNotice phase={phase} />
          {!onBack && (
            <div className="flex flex-col gap-1 border-t-2 border-line pt-3">
              <p className="text-small font-bold">{m("otherWays")}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-12"
                  onClick={() => {
                    cancel();
                    onByHand(carried());
                  }}
                >
                  {m("byHand")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-12"
                  onClick={() => {
                    cancel();
                    onPicture(carried());
                  }}
                >
                  {m("picture")}
                </Button>
              </div>
            </div>
          )}
          {updating && share}
        </div>

        <footer className="flex flex-none items-center gap-2 border-t border-line bg-sheet px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-panel sm:px-5 sm:pb-5">
          <Button
            variant="secondary"
            onClick={() => {
              cancel();
              (onBack ?? onClose)();
            }}
            className="min-h-12"
          >
            {onBack ? f("back") : t("cancel")}
          </Button>
          <Button type="submit" disabled={running || pending} className="min-h-12 flex-1">
            {running ? m("importing") : m("button")}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
