"use client";

import { useId, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { mapChanges } from "@/app/components/islet-map/MapChange";
import { Button } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { editorApi, type EditorEntity, type Me, type Revision } from "@/lib/editor-api";
import { entityHref } from "@/lib/entity-links";
import { ContributeFrame } from "./ContributeFrame";
import { editHref } from "./NamingQueue";
import {
  Notice,
  RevisionCard,
  textareaClasses,
  useEntryName,
  useErrorText,
  useLoad,
} from "./shared";

function ListState({
  data,
  error,
  empty,
  children,
}: {
  data: unknown[] | null;
  error: string;
  empty: string;
  children: ReactNode;
}) {
  const t = useTranslations("editor");
  if (error) return <Notice tone="error">{error}</Notice>;
  if (data === null) return <p className="text-muted">{t("loading")}</p>;
  if (data.length === 0) return <Notice>{empty}</Notice>;
  return <div className="flex flex-col gap-3">{children}</div>;
}


function ReviewActions({ revision, onDone }: { revision: Revision; onDone: (r: Revision) => void }) {
  const t = useTranslations("editor");
  const errorText = useErrorText();
  const noteId = useId();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<Revision>) {
    setBusy(true);
    setError("");
    try {
      onDone(await action());
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      {rejecting && (
        <label htmlFor={noteId} className="flex flex-col gap-1 text-fine font-extrabold">
          {t("review.noteLabel")}
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            maxLength={1000}
            autoFocus
            className={textareaClasses}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {rejecting ? (
          <>
            <Button
              disabled={busy || !note.trim()}
              onClick={() => void run(() => editorApi.reject(revision.id, note.trim()))}
            >
              {t("review.confirmReject")}
            </Button>
            <Button variant="quiet" disabled={busy} onClick={() => setRejecting(false)}>
              {t("cancel")}
            </Button>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={() => void run(() => editorApi.approve(revision.id))}>
              {t("review.approve")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setRejecting(true)}>
              {t("review.reject")}
            </Button>
            <Link href={editHref(revision.entity.id)} className="link self-center px-2 text-small">
              {t("review.openEntry")}
            </Link>
          </>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function Review() {
  const t = useTranslations("editor");
  const entryName = useEntryName();
  const { data, error } = useLoad("review", () => editorApi.reviewQueue({ limit: 100 }));
  const [done, setDone] = useState<Record<string, Revision>>({});
  return (
    <>
      <p className="mb-4 max-w-measure">{t("review.lead")}</p>
      <ListState data={data} error={error} empty={t("review.empty")}>
        {data?.map((revision) => {
          const result = done[revision.id];
          if (result) {
            return (
              <Notice key={revision.id} tone={result.status === "approved" ? "done" : "info"}>
                {t(result.status === "approved" ? "review.approved" : "review.rejected", {
                  name: entryName(result.entity.name),
                })}
              </Notice>
            );
          }
          return (
            <RevisionCard
              own={mapChanges}
              key={revision.id}
              revision={revision}
              actions={
                <ReviewActions
                  revision={revision}
                  onDone={(next) => setDone((all) => ({ ...all, [revision.id]: next }))}
                />
              }
            />
          );
        })}
      </ListState>
    </>
  );
}

export function ReviewQueue() {
  const t = useTranslations("editor");
  return (
    <ContributeFrame tab="review">
      {(me: Me) =>
        me.permissions.review ? <Review /> : <Notice>{t("review.seniorOnly")}</Notice>
      }
    </ContributeFrame>
  );
}


function Mine() {
  const t = useTranslations("editor");
  const { data, error } = useLoad("mine", () => editorApi.myEdits({ limit: 100 }));
  return (
    <>
      <p className="mb-4 max-w-measure">{t("mine.lead")}</p>
      <ListState data={data} error={error} empty={t("mine.empty")}>
        {data?.map((revision) => (
          <RevisionCard key={revision.id} revision={revision} own={mapChanges} />
        ))}
      </ListState>
    </>
  );
}

export function MyEdits() {
  return <ContributeFrame tab="mine">{() => <Mine />}</ContributeFrame>;
}


function RevertAction({ revision, onDone }: { revision: Revision; onDone: () => void }) {
  const t = useTranslations("editor");
  const errorText = useErrorText();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {asking ? (
          <>
            <span className="text-small font-bold">{t("history.confirm")}</span>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setError("");
                editorApi
                  .revert(revision.id, "")
                  .then(onDone)
                  .catch((failure: unknown) => {
                    setError(errorText(failure));
                    setBusy(false);
                  });
              }}
            >
              {t("history.revert")}
            </Button>
            <Button variant="quiet" size="sm" disabled={busy} onClick={() => setAsking(false)}>
              {t("cancel")}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>
            {t("history.revert")}
          </Button>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function EntryHistory({ entryId, me }: { entryId: string; me: Me }) {
  const t = useTranslations("editor");
  const { data, error, reload } = useLoad(`history:${entryId}`, () => editorApi.history(entryId));
  return (
    <ListState data={data} error={error} empty={t("history.empty")}>
      {data?.map((revision) => (
        <RevisionCard
              own={mapChanges}
          key={revision.id}
          revision={revision}
          showEntry={false}
          actions={
            me.permissions.review && revision.status === "approved" && revision.diff.length > 0 ? (
              <RevertAction revision={revision} onDone={reload} />
            ) : undefined
          }
        />
      ))}
    </ListState>
  );
}

export function useEntry(me: Me | null): {
  entryId: string;
  entry: EditorEntity | null;
  error: string;
  stamp: number;
  reload: () => void;
} {
  const entryId = useSearchParams().get("entry") ?? "";
  const t = useTranslations("editor");
  const { data, error, stamp, reload } = useLoad(me && entryId ? `entry:${entryId}` : null, () =>
    editorApi.entity(entryId),
  );
  return { entryId, entry: data, error: entryId ? error : t("errors.noEntry"), stamp, reload };
}

export function EntryLinks({ entry, current }: { entry: EditorEntity; current: "edit" | "history" }) {
  const t = useTranslations("editor");
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      {entry.visibility === "public" && entry.slug && (
        <Link href={entityHref(entry)} className="link">
          {t("links.article")}
        </Link>
      )}
      {current !== "edit" && (
        <Link href={editHref(entry.id)} className="link">
          {t("links.edit")}
        </Link>
      )}
      {current !== "history" && (
        <Link href={`/contribute/history?entry=${encodeURIComponent(entry.id)}`} className="link">
          {t("links.history")}
        </Link>
      )}
    </span>
  );
}

function HistoryBody({ me }: { me: Me }) {
  const { entryId, entry, error } = useEntry(me);
  const t = useTranslations("editor");
  const entryName = useEntryName();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!entry) return <p className="text-muted">{t("loading")}</p>;
  return (
    <>
      <h2 className="break-words">{entryName(entry.name)}</h2>
      <p className="mt-1.5 mb-4 text-small">
        <EntryLinks entry={entry} current="history" />
      </p>
      <EntryHistory entryId={entryId} me={me} />
    </>
  );
}

function HistoryTitle() {
  const t = useTranslations("editor");
  return <>{t("history.title")}</>;
}

export function HistoryView() {
  return (
    <ContributeFrame title={<HistoryTitle />}>{(me) => <HistoryBody me={me} />}</ContributeFrame>
  );
}
