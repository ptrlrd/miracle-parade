"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { Button, TextInput } from "@/app/components/ui";
import { ApiError, editorApi } from "@/lib/editor-api";
import { UID_PATTERN, importProblem, previewIsEmpty, type EnkaPreview } from "@/lib/enka-import";

type Outcome = { left: number } | null;
type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "problem"; key: string }
  | { kind: "done"; left: number };

let knownAvailable: boolean | null = null;

export function useImportAvailable(): boolean {
  const account = useAccount();
  const signedIn = account.status === "signedIn";
  const [available, setAvailable] = useState(knownAvailable === true);
  useEffect(() => {
    if (!signedIn || knownAvailable !== null) return;
    let live = true;
    editorApi
      .importStatus()
      .then((status) => {
        knownAvailable = status.available;
        if (live) setAvailable(status.available);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [signedIn]);
  return signedIn && available;
}

export function UidImport({
  initialUid = "",
  onImport,
}: {
  initialUid?: string;
  onImport: (preview: EnkaPreview) => Outcome;
}) {
  const t = useTranslations("uidImport");
  const id = useId();
  const available = useImportAvailable();
  const [uid, setUid] = useState(initialUid);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const busy = useRef(false);

  if (!available) return null;

  async function run() {
    const typed = uid.trim();
    if (busy.current) return;
    if (!UID_PATTERN.test(typed)) {
      setPhase({ kind: "problem", key: "badUid" });
      return;
    }
    busy.current = true;
    setPhase({ kind: "loading" });
    try {
      const preview = await editorApi.importPlayer(typed);
      const outcome = previewIsEmpty(preview) ? null : onImport(preview);
      setPhase(outcome ? { kind: "done", left: outcome.left } : { kind: "problem", key: "nothing" });
    } catch (failure) {
      const key = importProblem(failure instanceof ApiError ? failure.status : null);
      if (key === "off") knownAvailable = false;
      setPhase({ kind: "problem", key });
    } finally {
      busy.current = false;
    }
  }

  function onKey(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void run();
  }

  return (
    <div role="group" aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-2 rounded-ctl bg-note p-3 sm:col-span-2">
      <div>
        <span id={`${id}-title`} className="text-small font-bold">
          {t("title")}
        </span>
        <p className="text-fine text-muted">{t("hint")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-fine font-bold">
          {t("uid")}
          <TextInput
            value={uid}
            onChange={(event) => setUid(event.target.value)}
            onKeyDown={onKey}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={12}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <Button type="button" className="min-h-11" disabled={phase.kind === "loading"} onClick={() => void run()}>
          {phase.kind === "loading" ? t("loading") : t("button")}
        </Button>
      </div>
      {phase.kind === "loading" && (
        <p role="status" className="text-fine text-muted">
          {t("waiting")}
        </p>
      )}
      {phase.kind === "problem" && <Notice tone="error">{t(`problems.${phase.key}` as "problems.nothing")}</Notice>}
      {phase.kind === "done" && (
        <Notice tone="done">{phase.left > 0 ? t("doneLeft", { count: phase.left }) : t("done")}</Notice>
      )}
    </div>
  );
}
