"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { readSavedLooks, writeSavedLooks } from "@/app/components/character/saved-looks-store";
import { Button, inputClasses } from "@/app/components/ui";
import { idsFromPicks } from "@/lib/character";
import {
  addSavedLook,
  MAX_LOOK_NAME,
  newLookId,
  removeSavedLook,
  renameSavedLook,
  type SavedLook,
} from "@/lib/saved-looks";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

export function SaveLookDialog({
  title,
  pose,
  onSaved,
  onClose,
}: {
  title: string;
  pose: string | null;
  onSaved: (look: SavedLook) => void;
  onClose: () => void;
}) {
  const { state, policy } = useStudio();
  const { t } = useStudioNames();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(title);
  const [error, setError] = useState(false);
  const id = useId();

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const save = () => {
    const entry = {
      id: newLookId(Date.now(), Math.random()),
      name: name.trim() || title,
      look: state.look,
      pose,
      savedAt: Date.now(),
    };
    const next = addSavedLook(readSavedLooks(policy.savedLooksKey), entry);
    if (!writeSavedLooks(next, policy.savedLooksKey)) {
      setError(true);
      return;
    }
    onSaved(next[0]);
    onClose();
  };

  return (
    <StudioDialog
      title={t("save.title")}
      onClose={onClose}
      footer={
        <>
          <Button type="submit" form={`${id}form`}>
            {t("save.submit")}
          </Button>
          <Button variant="quiet" onClick={onClose}>
            {t("save.cancel")}
          </Button>
        </>
      }
    >
      <form
        id={`${id}form`}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <label htmlFor={`${id}name`} className="mb-1.5 block text-small font-extrabold">
          {t("save.name")}
        </label>
        <input
          ref={input}
          type="text"
          className={inputClasses()}
          id={`${id}name`}
          value={name}
          maxLength={MAX_LOOK_NAME}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${id}error` : undefined}
        />
        {error && (
          <p id={`${id}error`} role="alert" className="mt-2 text-small font-bold text-danger">
            {t("save.quotaFull")}
          </p>
        )}
      </form>
    </StudioDialog>
  );
}

export function SavedLooksDialog({
  looks,
  onLoad,
  onClose,
}: {
  looks: readonly SavedLook[];
  onLoad: (look: SavedLook) => void;
  onClose: () => void;
}) {
  const { manifest, policy } = useStudio();
  const { t, locale } = useStudioNames();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const [removed, setRemoved] = useState<{ name: string; before: SavedLook[] } | null>(null);
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (removed) undo.current?.focus();
  }, [removed]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const write = (next: SavedLook[]) => setError(!writeSavedLooks(next, policy.savedLooksKey));
  const remove = (entry: SavedLook) => {
    setRemoved({ name: entry.name, before: [...looks] });
    write(removeSavedLook(looks, entry.id));
  };
  return (
    <StudioDialog title={t("savedLooks.title")} onClose={onClose}>
      {error && (
        <p role="alert" className="mb-3 text-small font-bold text-danger">
          {t("save.quotaFull")}
        </p>
      )}
      <div role="status">
        {removed && (
          <p className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-ctl border border-line-strong bg-chip px-3.5 py-2 text-small font-bold text-ink">
            <span className="min-w-0 break-words">{t("savedLooks.removed", { name: removed.name })}</span>
            <button
              ref={undo}
              type="button"
              onClick={() => {
                write(removed.before);
                setRemoved(null);
              }}
              className="inline-flex min-h-11 flex-none cursor-pointer items-center rounded-ctl border-2 border-line-strong bg-paper px-4 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:bg-raise"
            >
              {t("savedLooks.undoRemove")}
            </button>
          </p>
        )}
      </div>
      {looks.length === 0 ? (
        <p className="rounded-tile border-2 border-dashed border-rule-strong px-4 py-6 text-center text-small text-muted">
          {t("savedLooks.empty")}
        </p>
      ) : (
        <ul>
          {looks.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-2.5 last:border-b-0"
            >
              {editing === entry.id ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    write(renameSavedLook(looks, entry.id, draft));
                    setEditing(null);
                  }}
                >
                  <input
                    ref={(node) => node?.focus()}
                    type="text"
                    className={inputClasses()}
                    aria-label={t("savedLooks.rename")}
                    value={draft}
                    maxLength={MAX_LOOK_NAME}
                    onChange={(event) => setDraft(event.target.value)}
                    onFocus={(event) => event.currentTarget.select()}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        setEditing(null);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    aria-label={t("savedLooks.renameSubmit")}
                    title={t("savedLooks.renameSubmit")}
                    className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl bg-action text-action-ink"
                  >
                    <Check aria-hidden className="size-5" strokeWidth={2.75} />
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block text-small font-extrabold break-words">{entry.name}</span>
                    <span className="block text-micro text-muted">
                      {t("pieceCount", { count: idsFromPicks(manifest, entry.look.pieces).length })} ·{" "}
                      {date.format(entry.savedAt)}
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-1.5">
                    <Button size="sm" className="min-h-11" onClick={() => onLoad(entry)}>
                      {t("savedLooks.load")}
                    </Button>
                    <button
                      type="button"
                      aria-label={`${t("savedLooks.rename")}: ${entry.name}`}
                      title={t("savedLooks.rename")}
                      onClick={() => {
                        setDraft(entry.name);
                        setEditing(entry.id);
                      }}
                      className="inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink hover:border-line-strong"
                    >
                      <Pencil aria-hidden className="size-4" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={t("savedLooks.removeNamed", { name: entry.name })}
                      title={t("savedLooks.remove")}
                      onClick={() => remove(entry)}
                      className="inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-danger hover:border-line-strong"
                    >
                      <Trash2 aria-hidden className="size-4" strokeWidth={2.5} />
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </StudioDialog>
  );
}
