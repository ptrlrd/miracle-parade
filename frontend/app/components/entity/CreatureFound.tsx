"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { useAccount } from "@/app/components/account/account-store";
import { FoundToggle } from "@/app/components/found";
import { useFound } from "@/app/components/found/found-store";
import { Button, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  CATCH_EVENT,
  RECORDS_PATH,
  checkSize,
  findOwn,
  nameChoice,
  withSaved,
  withoutCreature,
  type SizeRange,
} from "@/lib/catch-records";
import { ApiError, editorApi, type OwnCatch } from "@/lib/editor-api";

interface Props {
  id: string;
  name: string;
}

export function CreatureFound({ id, name }: Props) {
  const t = useTranslations("catchRecords");
  const fb = useTranslations("friendBoard");
  const format = useSiteFormatter();
  const uid = useId();
  const account = useAccount();
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const signedIn = userId !== null;
  const ownKey = `${userId}:${id}`;
  const { found } = useFound(id, "critter");
  const [mine, setMine] = useState<{ key: string; records: OwnCatch[]; range: SizeRange | null } | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<"toggle" | "edit">("toggle");

  useEffect(() => {
    if (!signedIn || !found) return;
    let current = true;
    Promise.all([editorApi.myCatches(), editorApi.creatureCatches(id)])
      .then(([own, creature]) => {
        if (current) setMine({ key: ownKey, records: own.records, range: creature.range });
      })
      .catch(() => {
        if (current) setMine({ key: ownKey, records: [], range: null });
      });
    return () => {
      current = false;
    };
  }, [signedIn, found, id, ownKey]);

  useEffect(() => {
    if (open) document.getElementById(`${uid}-input`)?.focus();
  }, [open, uid]);

  const ready = mine?.key === ownKey ? mine : null;
  const own = ready ? findOwn(ready.records, id) : null;
  const nameSetting = nameChoice(picked, own);
  const range = ready?.range ?? null;
  const number = (value: number) => format.number(value, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function show(from: "toggle" | "edit") {
    returnTo.current = from;
    setText(own ? String(own.sizeCm) : "");
    setPicked(null);
    setNotice(null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setNotice(null);
    const wanted = returnTo.current;
    requestAnimationFrame(() => {
      const edit = document.getElementById(`${uid}-edit`);
      (wanted === "edit" && edit ? edit : toggleRef.current)?.focus();
    });
  }

  function changed() {
    window.dispatchEvent(new Event(CATCH_EVENT));
  }

  function failure(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 422) return error.message || t("errors.refused");
    return fb("errors.failed");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const check = checkSize(text, range);
    if (!check.ok) {
      const bound = range ? number(check.error === "tooBig" ? range.max : range.min) : "";
      setNotice({ tone: "error", text: t(`errors.${check.error}`, { size: bound }) });
      document.getElementById(`${uid}-input`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const saved = await editorApi.saveCatch({ creature: id, sizeCm: check.size, ...nameSetting.sent });
      setMine((now) => ({
        key: ownKey,
        records: withSaved(now?.key === ownKey ? now.records : [], saved.record),
        range: now?.key === ownKey ? now.range : null,
      }));
      changed();
      if (saved.improved || saved.record.sizeCm === check.size) {
        close();
      } else {
        setText(String(saved.record.sizeCm));
        setNotice({ tone: "error", text: t("keptBigger", { size: number(saved.record.sizeCm) }) });
        document.getElementById(`${uid}-input`)?.focus();
      }
    } catch (error) {
      setNotice({ tone: "error", text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      await editorApi.deleteCatch(id);
      setMine((now) => (now?.key === ownKey ? { ...now, records: withoutCreature(now.records, id) } : now));
      changed();
      returnTo.current = "toggle";
      close();
    } catch (error) {
      setNotice({ tone: "error", text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  }

  const label = own ? t("editSize") : t("addSize");
  const showPanel = open && signedIn && found;

  return (
    <>
      <FoundToggle
        variant="pill"
        id={id}
        kind="critter"
        name={name}
        className="min-h-11"
        buttonRef={toggleRef}
        onMarked={() => {
          if (signedIn) show("toggle");
        }}
      />
      {signedIn && found && ready && !showPanel && (
        <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2">
          {own && (
            <span className="text-small font-extrabold tabular-nums">
              {t("yourBest", { size: t("cm", { size: number(own.sizeCm) }) })}
            </span>
          )}
          <Button
            id={`${uid}-edit`}
            variant="quiet"
            size="compact"
            className="min-h-11"
            aria-expanded={false}
            aria-controls={`${uid}-panel`}
            onClick={() => show("edit")}
          >
            {label}
          </Button>
        </span>
      )}
      {showPanel && (
        <form
          id={`${uid}-panel`}
          role="group"
          aria-labelledby={`${uid}-title`}
          onSubmit={save}
          onKeyDown={keys}
          noValidate
          className="panel on-ground order-last flex w-full max-w-measure flex-col gap-2.5 p-3"
        >
          <p id={`${uid}-title`} className="text-small font-extrabold">
            {t("panelTitle", { name })}
          </p>
          <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
            {t("size")}
            <TextInput
              id={`${uid}-input`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              inputMode="decimal"
              maxLength={8}
              autoComplete="off"
              aria-describedby={`${uid}-hint`}
              className="max-w-40"
            />
            <span id={`${uid}-hint`} className="text-fine font-normal text-muted">
              {range ? t("sizeRange", { min: number(range.min), max: number(range.max) }) : t("sizeHint")} {t("rules.best")}
            </span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small font-bold">
            <input
              type="checkbox"
              checked={nameSetting.shown}
              onChange={(event) => setPicked(event.target.checked)}
              className="size-5 flex-none accent-[var(--action-deep)]"
            />
            {t("anonymous")}
          </label>
          <p role="status" className={notice?.tone === "error" ? "text-small text-danger" : "sr-only"}>
            {notice?.text}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy} className="min-h-11">
              {busy ? fb("saving") : t("save")}
            </Button>
            <Button type="button" variant="quiet" className="min-h-11" onClick={close}>
              {t("skip")}
            </Button>
            {own && (
              <Button type="button" variant="quiet" className="min-h-11" disabled={busy} onClick={remove}>
                {t("removeRecord")}
              </Button>
            )}
            <Link href={RECORDS_PATH} className="link inline-flex min-h-11 items-center text-small font-bold">
              {t("title")}
            </Link>
          </div>
        </form>
      )}
    </>
  );
}
