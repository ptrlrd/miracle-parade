"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Notice } from "@/app/components/contribute/shared";
import Modal from "@/app/components/shell/Modal";
import { SheetClose } from "@/app/components/tools/MarketItemSheet";
import { RemoveListing } from "@/app/components/tools/MarketParts";
import { PartnerLink, ScanCredit } from "@/app/components/tools/ScanCredit";
import { clockTime, useTimedWords } from "@/app/components/tools/scan-words";
import { localTime, useMinutesUntil, type PlanetScanControls } from "@/app/components/tools/use-planet-scan";
import { Button, IconTile } from "@/app/components/ui";
import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import type { OwnMarketListing } from "@/lib/editor-api";
import { cleanStarCode, starCodeError, starCodeServer } from "@/lib/friend-card";
import { cropArt, type MarketCatalog, type MarketDraft } from "@/lib/market-board";
import {
  focusAfter,
  isScanning,
  mayScanAgain,
  scanReason,
  scanStage,
  scanWarnings,
  shownWait,
  type PlanetScanRun,
  type ScanWarning,
} from "@/lib/planet-scan";

export function useScanFailure(): (scan: PlanetScanRun) => string {
  const t = useTranslations("marketBoard.planetScan.problems");
  return (scan) => {
    const reason = scanReason(scan.reason);
    if (reason === "gone" || reason === "shape" || reason === "daily") return t(reason, { code: scan.starCode });
    return t(reason);
  };
}

function useWarningText(): (warning: ScanWarning) => string {
  const t = useTranslations("marketBoard.planetScan");
  const serverName = useTranslations("server.names");
  return (warning) => {
    if (warning.kind === "otherServer") {
      return t("otherServer", { server: serverName(warning.server), saved: serverName(warning.saved) });
    }
    return warning.kind === "replacesOther" ? t("replacesOther", { code: warning.code }) : t("replacesTyped");
  };
}

export function useScanPlace(): (scan: PlanetScanRun) => string {
  const t = useTranslations("marketBoard.planetScan");
  return (scan) => {
    const wait = shownWait(scan.waitSeconds);
    return [
      scan.position === null ? null : t("place", { position: scan.position }),
      wait === null
        ? null
        : wait.unit === "seconds"
          ? t("seconds", { seconds: wait.value })
          : t("minutes", { minutes: wait.value }),
    ]
      .filter((part) => part !== null)
      .join(" · ");
  };
}

function Running({ scan, offline }: { scan: PlanetScanRun; offline: boolean }) {
  const t = useTranslations("marketBoard.planetScan");
  const place = useScanPlace()(scan);
  return (
    <div className="flex flex-col gap-2">
      <div role="status" className="flex flex-col gap-1">
        <p className="text-lead font-extrabold">
          {scan.state === "working" ? t("working", { code: scan.starCode }) : t("waiting")}
        </p>
        {scan.paused && <p className="text-small">{t("paused")}</p>}
        {scan.slow && <p className="text-small">{t("slow")}</p>}
        {offline && <p className="text-small font-bold">{t("offline")}</p>}
      </div>
      {scan.state === "waiting" && place && <p className="text-small tabular-nums">{place}</p>}
      <p className="text-small text-muted">{t("canClose")}</p>
      <ScanCredit />
    </div>
  );
}

function Done({
  catalog,
  listing,
  money,
}: {
  catalog: MarketCatalog;
  listing: OwnMarketListing;
  money: (amount: number) => string;
}) {
  const t = useTranslations("marketBoard.planetScan");
  const { formatFor } = useTimedWords();
  const { scan } = listing;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {listing.crops.map(({ id, price }) => {
          const crop = catalog.crops.find((known) => known.id === id);
          return (
            <li key={id} className="flex items-center gap-2.5 rounded-ctl border border-line bg-paper px-2.5 py-2">
              <IconTile entity={crop && cropArt(crop)} size="sm" />
              <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">{crop?.name ?? id}</span>
              <span className="flex-none font-display text-lead font-extrabold tabular-nums">{money(price)}</span>
            </li>
          );
        })}
      </ul>
      {scan && <p className="text-small">{t("until", { time: clockTime(formatFor("planetScan.until"), scan.cropsUntil) })}</p>}
      {scan && scan.stockCount !== null && (
        <p className="text-small">
          {t("ownStock", { count: scan.stockCount })}{" "}
          <PartnerLink>{t("seeStock")}</PartnerLink>
        </p>
      )}
      <ScanCredit />
    </div>
  );
}

export function MarketScanSheet({
  catalog,
  initial,
  listing,
  controls,
  ready,
  updating,
  signedOut,
  savedServer,
  canImport,
  money,
  onImport,
  onPicture,
  onByHand,
  onAddItems,
  onRemove,
  removing,
  share,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  listing: OwnMarketListing | null;
  controls: PlanetScanControls;
  ready: boolean;
  updating: boolean;
  signedOut: boolean;
  savedServer: string;
  canImport: boolean;
  money: (amount: number) => string;
  onImport: (draft: MarketDraft) => void;
  onPicture: (draft: MarketDraft) => void;
  onByHand: (draft: MarketDraft) => void;
  onAddItems: () => void;
  onRemove: (() => Promise<string | null>) | null;
  removing: boolean;
  share: ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.planetScan");
  const m = useTranslations("marketBoard.import");
  const s = useTranslations("marketBoard.share");
  const fb = useTranslations("friendBoard");
  const { formatFor } = useTimedWords();
  const failure = useScanFailure();
  const warningText = useWarningText();
  const { state, starting, offline, stopped, overwrites } = controls;
  const scan = state?.scan ?? null;
  const kept = state?.keep && !state.keep.ended ? state.keep : null;
  const [starCode, setStarCode] = useState(scan?.starCode || initial.starCode);
  const [server, setServer] = useState(starCodeServer(scan?.starCode ?? "") ?? initial.server);
  const [wantsKeep, setWantsKeep] = useState(false);
  const [keepNote, setKeepNote] = useState<"off" | "failed" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const running = isScanning(scan);
  const asking = overwrites !== null;
  const done = scan?.state === "done" && listing !== null;
  const failed = scan?.state === "failed" ? scan : null;
  const code = cleanStarCode(starCode);
  const sameAsFailed = failed !== null && code === failed.starCode;
  const minutes = useMinutesUntil(sameAsFailed ? failed.retryAt : null);
  const keepsThis = kept !== null && kept.starCode === code;
  const blocked = sameAsFailed && !mayScanAgain(scanReason(failed.reason));
  const warnings = running || done || asking ? [] : scanWarnings(starCode, savedServer, listing);

  const stage = scanStage({
    scan,
    hasListing: listing !== null,
    starting,
    stopped,
    confirming: asking,
  });
  const shownStage = ready ? stage : "form";

  const stageBefore = useRef(shownStage);

  useEffect(() => {
    const target = focusAfter(shownStage, stageBefore.current);
    stageBefore.current = shownStage;
    if (target === "field") field.current?.querySelector("input")?.focus();
    else if (target) (target === "message" ? message : heading).current?.focus();
  }, [shownStage]);

  function refuse(text: string) {
    setProblem(text);
    field.current?.querySelector("input")?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || starting || running || asking || minutes > 0 || blocked) return;
    if (starCode.trim() === "") return refuse(t("problems.empty"));
    if (code === null) return refuse(fb(`errors.${starCodeError(starCode) ?? "code"}`));
    setProblem(null);
    void controls.start(code, initial.name, wantsKeep);
  }

  async function changeKeep(next: boolean) {
    setKeepNote(null);
    if (!keepsThis) {
      setWantsKeep(next);
      return;
    }
    setWantsKeep(false);
    setKeepNote((await controls.setKeep(false)) ? "off" : "failed");
  }

  const carried = (): MarketDraft =>
    code === null ? initial : { ...initial, starCode: code, server: starCodeServer(code) ?? initial.server };

  const button = starting
    ? t("starting")
    : minutes > 0
      ? t("againIn", { minutes })
      : sameAsFailed
        ? t("again")
        : t("button");

  return (
    <Modal onClose={onClose} label={m("title")} className="items-end justify-center sm:items-center sm:p-6">
      <form
        onSubmit={submit}
        noValidate
        className="on-sheet flex h-dvh w-full flex-col bg-sheet text-ink sm:h-auto sm:max-h-[90dvh] sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop"
      >
        <header className="flex flex-none items-start gap-3 px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 ref={heading} tabIndex={-1} className="text-headline leading-tight outline-none">
              {done ? t("done") : updating ? s("update") : m("title")}
            </h2>
            {ready && !running && !done && <p className="mt-0.5 text-small text-muted">{t("lead")}</p>}
          </div>
          <SheetClose onClose={onClose} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3.5 pb-4 sm:px-5">
          {!ready && (
            <p role="status" className="text-small text-muted">
              {fb("checking")}
            </p>
          )}
          {ready && running && scan && <Running scan={scan} offline={offline} />}
          {ready && done && listing && <Done catalog={catalog} listing={listing} money={money} />}
          {ready && !running && !done && (
            <>
              <div ref={message} tabIndex={-1} className="flex flex-col gap-2 outline-none empty:hidden">
                {stopped && <Notice>{t("stopped")}</Notice>}
                {failed && sameAsFailed && !asking && (
                  <Notice tone="error">{failure(failed)}</Notice>
                )}
                {overwrites !== null && (
                  <>
                    <Notice tone="error">{t("overwrite", { code: overwrites })}</Notice>
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={starting} onClick={() => void controls.confirmOverwrite()}>
                        {t("overwriteYes")}
                      </Button>
                      <Button variant="secondary" disabled={starting} onClick={controls.cancelOverwrite}>
                        {t("overwriteNo")}
                      </Button>
                    </div>
                  </>
                )}
              </div>
              <div ref={field} className="flex min-w-0 flex-col gap-1">
                <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
                  {fb("starCode")}
                  <StarCodeInput
                    value={starCode}
                    server={server}
                    onCode={(next, nextServer) => {
                      setStarCode(next);
                      if (nextServer) setServer(nextServer);
                      setProblem(null);
                      setKeepNote(null);
                    }}
                    enterKeyHint="go"
                    placeholder=""
                    disabled={starting || asking}
                    aria-invalid={problem !== null}
                    className="h-12 font-display text-lead font-extrabold tracking-wide sm:h-12 sm:text-lead"
                  />
                  <span className="text-fine font-normal text-muted">{fb("starCodeHint")}</span>
                </label>
              </div>
              {problem && <Notice tone="error">{problem}</Notice>}
              {warnings.map((warning) => (
                <p key={warning.kind} className="text-small">
                  {warningText(warning)}
                </p>
              ))}
              <div>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
                  <input
                    type="checkbox"
                    checked={keepsThis || wantsKeep}
                    disabled={starting}
                    autoComplete="off"
                    onChange={(event) => void changeKeep(event.target.checked)}
                    className="mt-0.5 size-5 flex-none accent-[var(--action)]"
                  />
                  <span className="min-w-0">
                  <span className="block text-small font-bold">{t("keep")}</span>
                  <span className="block text-fine text-muted">
                    {keepsThis
                      ? t("keepUntil", {
                          date: formatFor("planetScan.keepUntil").dateTime(new Date(kept.until), {
                            month: "long",
                            day: "numeric",
                            ...localTime(),
                          }),
                        })
                      : t("keepHint", { days: state?.keepDays ?? 0 })}
                  </span>
                  </span>
                </label>
                {keepNote && (
                  <p role="status" className="text-fine font-bold">
                    {keepNote === "off" ? t("keepOff") : fb("errors.failed")}
                  </p>
                )}
              </div>
              <ScanCredit />
              {signedOut && <p className="text-fine text-muted">{s("remembered")}</p>}
              <div className="flex flex-col gap-1.5 border-t-2 border-line pt-3">
                <h3 className="text-small font-bold">{t("otherWays")}</h3>
                <div className="flex flex-wrap gap-2">
                  {canImport && (
                    <Button variant="secondary" disabled={starting} onClick={() => onImport(carried())}>
                      {t("byUid")}
                    </Button>
                  )}
                  <Button variant="secondary" disabled={starting} onClick={() => onPicture(carried())}>
                    {m("picture")}
                  </Button>
                  <Button variant="secondary" disabled={starting} onClick={() => onByHand(carried())}>
                    {m("byHand")}
                  </Button>
                </div>
              </div>
              {updating && share}
            </>
          )}
        </div>

        <footer className="flex flex-none flex-col gap-2 border-t border-line bg-sheet px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-panel sm:px-5 sm:pb-5">
          <div className="flex items-center gap-2">
            {running ? (
              <>
                <Button key="stop" variant="secondary" onClick={() => void controls.stop()}>
                  {t("stop")}
                </Button>
                <Button key="close" onClick={onClose} className="flex-1">
                  {t("close")}
                </Button>
              </>
            ) : done ? (
              <>
                <Button key="items" variant="secondary" onClick={onAddItems}>
                  {t("addItems")}
                </Button>
                <Button key="finish" onClick={onClose} className="flex-1">
                  {t("finish")}
                </Button>
              </>
            ) : (
              <>
                <Button key="cancel" variant="secondary" onClick={onClose}>
                  {s("cancel")}
                </Button>
                {!blocked && !asking && (
                  <Button
                    key="scan"
                    type="submit"
                    disabled={!ready || starting || removing || minutes > 0}
                    className="flex-1"
                  >
                    {button}
                  </Button>
                )}
              </>
            )}
          </div>
          {ready && updating && !running && !done && (
            <RemoveListing onRemove={onRemove} removing={removing} saving={starting} />
          )}
        </footer>
      </form>
    </Modal>
  );
}
