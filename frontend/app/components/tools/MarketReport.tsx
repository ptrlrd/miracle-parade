"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Check, Flag } from "lucide-react";
import { Notice } from "@/app/components/contribute/shared";
import { useShellStrings } from "@/app/components/shell/strings";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { markReported, useReported } from "@/app/components/tools/market-store";
import { Button, Status, Tag, TextInput } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  ApiError,
  editorApi,
  MARKET_REPORT_REASONS,
  type MarketReportReason,
  type ReportedListing,
} from "@/lib/editor-api";
import { textLength, tidyText } from "@/lib/friend-card";
import { scriptLang } from "@/lib/text-lang";

const NOTE_MAX = 200;

export function ReportForm({
  id,
  listingId,
  onClose,
}: {
  id: string;
  listingId: string;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.report");
  const share = useTranslations("marketBoard.share");
  const fb = useTranslations("friendBoard");
  const s = useShellStrings();
  const uid = useId();
  const [reason, setReason] = useState<MarketReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason) {
      setProblem(t("pick"));
      return;
    }
    setBusy(true);
    try {
      await editorApi.reportMarketListing(listingId, { reason, note: tidyText(note) });
      markReported(listingId);
      setSent(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        markReported(listingId);
        setSent(true);
      } else if (error instanceof ApiError && error.status === 429) {
        setProblem(t("slow"));
      } else if (error instanceof ApiError && error.status === 422 && error.message) {
        setProblem(error.message);
      } else {
        setProblem(fb("errors.failed"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      id={id}
      onSubmit={submit}
      noValidate
      aria-label={t("open")}
      className="flex flex-col gap-3 rounded-ctl bg-panel p-3"
    >
      <h3 className="text-subhead leading-tight">{t("open")}</h3>
      {sent ? (
        <>
          <p role="status" className="flex items-center gap-2 text-base font-bold">
            <Check aria-hidden className="size-5 flex-none" strokeWidth={3} />
            {t("thanks")}
          </p>
          <Button onClick={onClose} className="min-h-12">
            {s.close}
          </Button>
        </>
      ) : (
        <>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-small font-bold">{t("legend")}</legend>
            {MARKET_REPORT_REASONS.map((each) => (
              <label
                key={each}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-3 py-1.5 text-small font-bold transition-colors duration-150 hover:border-line-strong",
                  "has-[:checked]:border-action-press has-[:checked]:bg-tag-positive",
                  "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                )}
              >
                <input
                  type="radio"
                  name={`${uid}-reason`}
                  value={each}
                  checked={reason === each}
                  onChange={() => {
                    setReason(each);
                    setProblem(null);
                  }}
                  className="size-4 flex-none accent-[var(--action)]"
                />
                {t(`reasons.${each}`)}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-small font-bold">
            <span className="flex items-baseline justify-between gap-2">
              {t("note")}
              <span className="text-fine text-muted tabular-nums">
                {textLength(tidyText(note))}/{NOTE_MAX}
              </span>
            </span>
            <TextInput
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={NOTE_MAX}
              autoComplete="off"
              enterKeyHint="send"
            />
          </label>
          {problem && <Notice tone="error">{problem}</Notice>}
          <div className="flex items-center gap-2">
            <Button variant="secondary" disabled={busy} onClick={onClose} className="min-h-12">
              {share("cancel")}
            </Button>
            <Button type="submit" disabled={busy} className="min-h-12 flex-1">
              {busy ? fb("saving") : t("send")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

export function ReportButton({
  listingId,
  controls,
  open,
  onToggle,
}: {
  listingId: string;
  controls: string;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("marketBoard.report");
  const reported = useReported().has(listingId);
  return (
    <>
      <button
        type="button"
        disabled={reported && !open}
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controls}
        aria-label={reported ? t("done") : t("open")}
        title={reported ? t("done") : t("open")}
        className={cn(
          "ml-auto inline-flex min-h-11 min-w-11 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-fine font-extrabold transition-colors duration-150 hover:bg-raise disabled:cursor-default disabled:hover:bg-transparent",
          reported ? "text-muted" : "text-danger",
        )}
      >
        {reported ? (
          <Check aria-hidden className="size-4" strokeWidth={3} />
        ) : (
          <Flag aria-hidden className="size-[1.125rem]" strokeWidth={2.6} />
        )}
        {!reported && <span className="max-sm:hidden">{t("short")}</span>}
      </button>
    </>
  );
}

export function MarketReportsPanel({ stamp, onChanged }: { stamp: number; onChanged: () => void }) {
  const t = useTranslations("marketBoard.report");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const uid = useId();
  const [loaded, setLoaded] = useState<ReportedListing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    editorApi
      .marketReports()
      .then((found) => {
        if (current) setLoaded(found.listings);
      })
      .catch(() => {
        if (current) setLoaded([]);
      });
    return () => {
      current = false;
    };
  }, [stamp, turn]);

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setTurn((value) => value + 1);
    onChanged();
  }

  if (loaded === null) return null;
  return (
    <section aria-labelledby={`${uid}-reports`} className="panel flex flex-col gap-2.5">
      <h2 id={`${uid}-reports`} className="text-subhead">
        {t("admin.title")}
      </h2>
      {failed && <Notice tone="error">{fb("errors.failed")}</Notice>}
      {loaded.length === 0 && <p className="text-small text-muted">{t("admin.empty")}</p>}
      <ul className="flex flex-col gap-2">
        {loaded.map((listing) => (
          <li
            key={listing.listingId}
            className="flex flex-col gap-1.5 rounded-ctl border-2 border-line bg-paper p-2.5"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-display text-lead font-extrabold tracking-wide break-all tabular-nums">
                {listing.starCode}
              </span>
              {listing.name && <span className="text-small font-bold break-words" lang={scriptLang(listing.name)}>{listing.name}</span>}
              <Tag>{serverName(listing.server as "america" | "europe" | "asia" | "tw")}</Tag>
              <Status kind={listing.hidden ? "updated" : "verified"}>
                {listing.hidden ? t("admin.hidden") : t("admin.count", { count: listing.reports.length })}
              </Status>
            </div>
            <ul className="flex flex-col gap-0.5 text-fine">
              {listing.reports.map((report, at) => (
                <li key={at}>
                  <b>{t(`reasons.${report.reason}`)}</b>
                  {report.note && <span className="break-words"> · {report.note}</span>}
                </li>
              ))}
            </ul>
            {(listing.crops.length > 0 || listing.shop.length > 0) && (
              <p className="text-fine break-words text-muted">
                {[...listing.crops, ...listing.shop].join(", ")}
              </p>
            )}
            {listing.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={listing.photo}
                alt=""
                loading="lazy"
                className="aspect-[5/7] h-28 w-20 rounded-ctl border-2 border-line object-cover"
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="min-h-11"
                onClick={() => act(() => editorApi.dismissMarketReports(listing.listingId))}
              >
                {t("admin.dismiss")}
              </Button>
              {listing.photo && (
                <ConfirmButton
                  danger
                  label={t("admin.removePhoto")}
                  confirmLabel={fb("removeYes")}
                  cancelLabel={fb("keep")}
                  onConfirm={() => act(() => editorApi.removeMarketPhoto(listing.listingId))}
                />
              )}
              <ConfirmButton
                danger
                label={fb("remove")}
                confirmLabel={fb("removeYes")}
                cancelLabel={fb("keep")}
                onConfirm={() => act(() => editorApi.removeMarketListing(listing.listingId))}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
