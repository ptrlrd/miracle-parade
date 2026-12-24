"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { Button, TextInput } from "@/app/components/ui";
import { ApiError, editorApi } from "@/lib/editor-api";
import {
  LEFT_KINDS,
  UID_PATTERN,
  cleanUid,
  importProblem,
  importWait,
  previewIsEmpty,
  type UidPreview,
  type ImportOutcome,
} from "@/lib/uid-import";

export type ImportPhase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "problem"; key: string; minutes?: number }
  | { kind: "done"; outcome: ImportOutcome }
  | { kind: "undone" };

export type ImportStatus = "unknown" | "on" | "off";

let knownAvailable: boolean | null = null;

export function useImportStatus(): ImportStatus {
  const account = useAccount();
  const signedIn = account.status === "signedIn";
  const [available, setAvailable] = useState<boolean | null>(knownAvailable);
  useEffect(() => {
    if (!signedIn || knownAvailable !== null) return;
    let live = true;
    editorApi
      .importStatus()
      .then((status) => {
        knownAvailable = status.available;
        if (live) setAvailable(status.available);
      })
      .catch(() => {
        knownAvailable = false;
        if (live) setAvailable(false);
      });
    return () => {
      live = false;
    };
  }, [signedIn]);
  if (account.status === "idle" || account.status === "loading") return "unknown";
  if (!signedIn) return "off";
  if (available === null) return "unknown";
  return available ? "on" : "off";
}

let knownAnonymousAvailable: boolean | null = null;

export function useAnonymousImportAvailable(): boolean {
  const [available, setAvailable] = useState<boolean | null>(knownAnonymousAvailable);
  useEffect(() => {
    if (knownAnonymousAvailable !== null) return;
    let live = true;
    editorApi
      .importAnonymousStatus()
      .then((status) => {
        knownAnonymousAvailable = status.available;
        if (live) setAvailable(status.available);
      })
      .catch(() => {
        if (live) setAvailable(false);
      });
    return () => {
      live = false;
    };
  }, []);
  return available === true;
}

export function useImportAvailable(): boolean {
  return useImportStatus() === "on";
}

export function useImportRunner({
  onImport,
  stamp,
  onBusy,
  anonymous = false,
}: {
  onImport: (preview: UidPreview) => ImportOutcome | null | Promise<ImportOutcome | null>;
  stamp?: unknown;
  onBusy?: (busy: boolean) => void;
  anonymous?: boolean;
}) {
  const [phase, setPhase] = useState<ImportPhase>({ kind: "idle" });
  const busy = useRef(false);
  const baseline = useRef<unknown>(undefined);
  const armed = useRef(false);
  const attempt = useRef(0);

  useEffect(
    () => () => {
      attempt.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (phase.kind !== "done" || !phase.outcome.undo) return;
    if (!armed.current) {
      armed.current = true;
      baseline.current = stamp;
      return;
    }
    if (baseline.current !== stamp) {
      setPhase({ kind: "done", outcome: { ...phase.outcome, undo: undefined } });
    }
  }, [stamp, phase]);

  async function run(typed: string) {
    if (busy.current) return;
    const uid = cleanUid(typed);
    if (!UID_PATTERN.test(uid)) {
      setPhase({ kind: "problem", key: "badUid" });
      return;
    }
    busy.current = true;
    armed.current = false;
    attempt.current += 1;
    const mine = attempt.current;
    onBusy?.(true);
    setPhase({ kind: "loading" });
    try {
      const preview = anonymous
        ? await editorApi.importPlayerAnonymous(uid)
        : await editorApi.importPlayer(uid);
      if (attempt.current !== mine) return;
      const outcome = previewIsEmpty(preview) ? null : await onImport(preview);
      if (attempt.current !== mine) return;
      if (outcome && outcome.filled.length > 0) setPhase({ kind: "done", outcome });
      else setPhase({ kind: "problem", key: "nothing" });
    } catch (failure) {
      if (attempt.current !== mine) return;
      const status = failure instanceof ApiError ? failure.status : null;
      const retryAfter = failure instanceof ApiError ? failure.retryAfter : undefined;
      const key = importProblem(status, retryAfter);
      if (key === "off") knownAvailable = false;
      setPhase({ kind: "problem", key, minutes: importWait(retryAfter).minutes });
    } finally {
      if (attempt.current === mine) {
        busy.current = false;
        onBusy?.(false);
      }
    }
  }

  function cancel() {
    if (!busy.current) return;
    attempt.current += 1;
    busy.current = false;
    onBusy?.(false);
    setPhase({ kind: "idle" });
  }

  function undo() {
    if (phase.kind !== "done" || !phase.outcome.undo) return;
    phase.outcome.undo();
    setPhase({ kind: "undone" });
  }

  return { phase, run, undo, cancel, setPhase };
}

export function ImportNotice({
  phase,
  onUndo,
}: {
  phase: ImportPhase;
  onUndo?: () => void;
}) {
  const t = useTranslations("uidImport");
  const serverName = useTranslations("server.names");
  const format = useSiteFormatter();
  if (phase.kind === "loading") {
    return (
      <p role="status" className="text-fine text-muted">
        {t("waiting")}
      </p>
    );
  }
  if (phase.kind === "problem") {
    return (
      <Notice tone="error">
        {t(`problems.${phase.key}` as "problems.limitedMinutes", { minutes: phase.minutes ?? 0 })}
      </Notice>
    );
  }
  if (phase.kind === "undone") return <Notice tone="info">{t("undone")}</Notice>;
  if (phase.kind !== "done") return null;
  const { filled, missing, left, leftBy, listing, overlap, lookUnread, market, undo, card } = phase.outcome;
  const names = (fields: typeof filled) =>
    format.list(
      fields.map((field) => t(`fields.${field}`)),
      { type: "conjunction" },
    );
  const leftOut = leftBy
    ? LEFT_KINDS.filter((kind) => (leftBy[kind] ?? 0) > 0).map((kind) =>
        t(`left.${kind}`, { count: leftBy[kind] ?? 0 }),
      )
    : left > 0
      ? [t("left.other", { count: left })]
      : [];
  const listed = listing
    ? listing.name && listing.server
      ? t("listing", { name: listing.name, server: serverName(listing.server) })
      : listing.name
        ? t("listingName", { name: listing.name })
        : listing.server
          ? t("listingServer", { server: serverName(listing.server) })
          : ""
    : "";
  const onlyServer = filled.length === 1 && filled[0] === "server";
  const clean =
    missing.length === 0 && leftOut.length === 0 && !overlap && !onlyServer && !lookUnread && !market && card !== "failed";
  return (
    <Notice tone={clean ? "done" : "info"}>
      <span className="block">
        {onlyServer ? t("onlyServer") : t("filled", { fields: names(filled) })}
        {missing.length > 0 && ` ${t("missing", { fields: names(missing) })}`}
        {leftOut.map((text) => ` ${text}`).join("")}
        {!!overlap && overlap > 0 && ` ${t("overlap", { count: overlap })}`}
        {lookUnread && ` ${t("lookUnread")}`}
        {market && ` ${t(market === "closed" ? "marketClosed" : "marketEmpty")}`}
        {card && ` ${t(card === "updated" ? "cardUpdated" : "cardNotUpdated")}`}
      </span>
      {listed && <span className="mt-1 block font-bold">{listed}</span>}
      {undo && onUndo && (
        <Button type="button" variant="quiet" size="sm" className="mt-1 min-h-11!" onClick={onUndo}>
          {t("undo")}
        </Button>
      )}
    </Notice>
  );
}

export function UidImport({
  initialUid = "",
  title,
  disabled = false,
  stamp,
  onBusy,
  onImport,
}: {
  initialUid?: string;
  title?: string | null;
  disabled?: boolean;
  stamp?: unknown;
  onBusy?: (busy: boolean) => void;
  onImport: (preview: UidPreview) => ImportOutcome | null | Promise<ImportOutcome | null>;
}) {
  const t = useTranslations("uidImport");
  const id = useId();
  const available = useImportAvailable();
  const [uid, setUid] = useState(initialUid);
  const { phase, run, undo } = useImportRunner({ onImport, stamp, onBusy });

  if (!available) return null;

  const heading = title === undefined ? t("title") : title;
  const loading = phase.kind === "loading";

  function onKey(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!disabled) void run(uid);
  }

  return (
    <div
      role="group"
      aria-labelledby={heading ? `${id}-title` : undefined}
      aria-label={heading ? undefined : t("title")}
      className="flex min-w-0 flex-col gap-2 rounded-ctl bg-note p-3 sm:col-span-2"
    >
      {heading && (
        <span id={`${id}-title`} className="text-small font-bold">
          {heading}
        </span>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-fine font-bold">
          {t("uid")}
          <TextInput
            value={uid}
            onChange={(event) => setUid(event.target.value)}
            onKeyDown={onKey}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <Button
          type="button"
          className="min-h-11"
          disabled={loading || disabled}
          onClick={() => void run(uid)}
        >
          {loading ? t("loading") : t("button")}
        </Button>
      </div>
      <ImportNotice phase={phase} onUndo={undo} />
    </div>
  );
}
