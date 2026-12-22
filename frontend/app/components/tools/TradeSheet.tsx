"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Notice } from "@/app/components/contribute/shared";
import { useAccount } from "@/app/components/account/account-store";
import Modal from "@/app/components/shell/Modal";
import { ItemPicker } from "@/app/components/tools/ItemPicker";
import { SheetClose } from "@/app/components/tools/MarketItemSheet";
import { Button, Segmented, TextInput, buttonClasses } from "@/app/components/ui";
import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { cn } from "@/lib/cn";
import type { GameServer } from "@/lib/daily-reset";
import { ApiError, editorApi, signInHref, type OwnTradeListing } from "@/lib/editor-api";
import { FRIEND_NOTE_MAX, textLength, tidyText } from "@/lib/friend-card";
import type { IndexEntry } from "@/lib/search-index";
import {
  TRADE_KINDS,
  TRADE_PATH,
  TRADE_PER_KIND,
  checkTrade,
  ownCount,
  type TradeDraft,
  type TradeKind,
} from "@/lib/trade";

const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

export function TradeSheet({
  server,
  knownCode,
  own,
  onSaved,
  onRemember,
  onClose,
}: {
  server: GameServer;
  knownCode: string;
  own: readonly OwnTradeListing[];
  onSaved: (listing: OwnTradeListing) => void;
  onRemember: (code: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.trading");
  const trade = useTranslations("tradeBoard");
  const share = useTranslations("marketBoard.share");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const profit = useTranslations("profit");
  const account = useAccount({ eager: true });
  const uid = useId();
  const [kind, setKind] = useState<TradeKind>("sell");
  const [chosen, setChosen] = useState<IndexEntry | null>(null);
  const [draft, setDraft] = useState({ quantity: "1", price: "", note: "", starCode: knownCode });
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; field?: keyof TradeDraft } | null>(null);

  const full = ownCount(own, kind) >= TRADE_PER_KIND;
  const fullText = t(kind === "sell" ? "fullSell" : "fullWanted", { count: TRADE_PER_KIND });
  const showCode = changing || knownCode === "";
  const invalid = (field: keyof TradeDraft) => (problem?.field === field ? true : undefined);

  function failure(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return t("signInAgain");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (full) {
      setProblem({ text: fullText });
      return;
    }
    const check = checkTrade(kind, {
      item: chosen?.id ?? "",
      quantity: draft.quantity,
      price: draft.price,
      server,
      starCode: draft.starCode,
      note: draft.note,
    });
    if (!check.ok) {
      const fieldError = check.error === "item" || check.error === "quantity" || check.error === "price";
      if (check.field === "starCode") setChanging(true);
      setProblem({
        text: fieldError ? trade(`errors.${check.error as "item"}`) : fb(`errors.${check.error as "code"}`),
        field: check.field,
      });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const saved = await editorApi.addTradeListing(check.listing);
      if (check.listing.starCode !== knownCode) onRemember(check.listing.starCode);
      onSaved(saved.listing);
    } catch (error) {
      setProblem({ text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  const waiting = account.status === "idle" || account.status === "loading";

  return (
    <Modal onClose={onClose} label={t("open")} className="items-end justify-center sm:items-center sm:p-6">
      <form
        onSubmit={submit}
        noValidate
        className="on-sheet flex h-dvh w-full flex-col bg-sheet text-ink sm:h-auto sm:max-h-[90dvh] sm:max-w-[34rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop"
      >
        <header className="flex flex-none items-start gap-3 px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight">{t("open")}</h2>
            <p className="mt-0.5 text-fine font-bold text-muted">{serverName(server)}</p>
          </div>
          <SheetClose onClose={onClose} />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4 sm:px-5">
          {waiting && (
            <p role="status" className="text-small text-muted">
              {t("checking")}
            </p>
          )}
          {account.status === "unavailable" && <p className="text-small">{t("unavailable")}</p>}
          {account.status === "signedOut" && (
            <div className="flex flex-col items-start gap-3">
              <p className="max-w-measure text-small font-bold">{t("signIn")}</p>
              <a rel="nofollow" href={signInHref(TRADE_PATH)} className={cn(buttonClasses(), "min-h-12")}>
                {fb("signIn")}
              </a>
            </div>
          )}
          {account.status === "signedIn" && (
            <div className="flex flex-col gap-3">
              <Segmented
                legend={t("kindLegend")}
                name={`${uid}-kind`}
                value={kind}
                onChange={(next) => {
                  setKind(next);
                  setProblem(null);
                }}
                options={TRADE_KINDS.map((each) => ({ value: each, label: trade(`kinds.${each}`) }))}
              />
              <ItemPicker
                label={trade("item")}
                chosen={chosen}
                onChoose={setChosen}
                invalid={invalid("item")}
              />
              <div className="grid grid-cols-2 gap-3">
                <label className={cn(labelClasses, "justify-between")}>
                  {trade("quantity")}
                  <TextInput
                    value={draft.quantity}
                    onChange={(event) => setDraft({ ...draft, quantity: event.target.value })}
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    aria-invalid={invalid("quantity")}
                    required
                  />
                </label>
                <label className={cn(labelClasses, "justify-between")}>
                  {trade("price", { coin: profit("dough") })}
                  <TextInput
                    value={draft.price}
                    onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                    inputMode="numeric"
                    maxLength={7}
                    autoComplete="off"
                    aria-invalid={invalid("price")}
                  />
                </label>
              </div>
              <label className={labelClasses}>
                <span className="flex items-baseline justify-between gap-2">
                  {fb("note")}
                  <span className="text-fine font-bold text-muted tabular-nums">
                    {textLength(tidyText(draft.note))}/{FRIEND_NOTE_MAX}
                  </span>
                </span>
                <TextInput
                  value={draft.note}
                  onChange={(event) => setDraft({ ...draft, note: event.target.value })}
                  maxLength={FRIEND_NOTE_MAX * 3}
                  autoComplete="off"
                  aria-invalid={invalid("note")}
                />
              </label>
              <div className="flex flex-col gap-1 border-t border-line pt-3">
                <p className="text-small">
                  <span className="font-bold">{fb("server")}</span> {serverName(server)}
                </p>
                {showCode ? (
                  <label className={labelClasses}>
                    {fb("starCode")}
                    <StarCodeInput
                      value={draft.starCode}
                      server={server}
                      onCode={(code) => setDraft({ ...draft, starCode: code })}
                      aria-invalid={invalid("starCode")}
                      aria-describedby={`${uid}-star-hint`}
                      required
                    />
                    <span id={`${uid}-star-hint`} className="text-fine font-normal text-muted">
                      {fb("starCodeHint")}
                    </span>
                  </label>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 text-small">
                      <span className="font-bold">{fb("starCode")}</span>{" "}
                      <span className="font-display font-extrabold tracking-wide break-all tabular-nums">
                        {draft.starCode}
                      </span>
                    </p>
                    <Button
                      variant="quiet"
                      size="sm"
                      className="min-h-11 flex-none"
                      onClick={() => setChanging(true)}
                    >
                      {t("change")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-none flex-col gap-2 border-t border-line bg-sheet px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-panel sm:px-5 sm:pb-5">
          {account.status === "signedIn" && full && !problem && <Notice tone="error">{fullText}</Notice>}
          {problem && <Notice tone="error">{problem.text}</Notice>}
          <p className="text-fine text-muted">{t("footer")}</p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" disabled={busy} onClick={onClose} className="min-h-12">
              {share("cancel")}
            </Button>
            {account.status === "signedIn" && (
              <Button type="submit" disabled={busy || full} className="min-h-12 flex-1">
                {busy ? fb("saving") : trade("post")}
              </Button>
            )}
          </div>
        </footer>
      </form>
    </Modal>
  );
}
