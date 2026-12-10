"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp, Eraser, FileText, X } from "lucide-react";
import { useConsentPending } from "@/app/components/analytics/analytics-store";
import { Link } from "@/i18n/navigation";
import {
  CHAT_STORAGE_KEY,
  addMessage,
  readExamples,
  readHelper,
  readThread,
  replyMessage,
  ringOffset,
  startersFor,
  type AskExamples,
  type AskHelper,
  type ChatMessage,
} from "@/lib/ask-chat";
import { ASK_QUESTION_MAX, answerParagraphs, checkQuestion, secondsLeft, type AskStatus } from "@/lib/ask-site";
import { cn } from "@/lib/cn";
import { askSiteQuestion, askSiteStatus } from "@/lib/editor-api";

const RING = 2 * Math.PI * 19;
const SPOT =
  "fixed right-3 z-40 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+0.75rem)] xl:right-5 xl:bottom-5";
const WINDOW =
  "fixed inset-x-2 z-40 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+5.25rem)] top-[4.75rem] sm:left-auto sm:right-3 sm:w-[23.75rem] xl:right-5 xl:bottom-[5.75rem] xl:top-auto xl:h-[min(35rem,calc(100dvh-11rem))]";

function deadline(seconds: number): number {
  return Date.now() + seconds * 1000;
}

function loadThread(): ChatMessage[] {
  try {
    return readThread(window.sessionStorage.getItem(CHAT_STORAGE_KEY));
  } catch {
    return [];
  }
}

function saveThread(thread: readonly ChatMessage[]): void {
  try {
    if (thread.length === 0) window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
    else window.sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(thread));
  } catch {
  }
}

function Face({ helper, className }: { helper: AskHelper | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!helper?.icon || broken) {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-tile-pink font-display font-extrabold text-ink",
          className,
        )}
      >
        ?
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={helper.icon}
      alt=""
      decoding="async"
      onError={() => setBroken(true)}
      className={cn("rounded-full bg-tile-pink object-cover", className)}
    />
  );
}

function Dots() {
  return (
    <span aria-hidden className="inline-flex items-center gap-1 py-1">
      {[0, 1, 2].map((at) => (
        <span
          key={at}
          className="size-2 rounded-full bg-line-strong motion-safe:animate-[ask-dot_1.2s_ease-in-out_infinite]"
          style={{ animationDelay: `${at * 0.18}s` }}
        />
      ))}
    </span>
  );
}

export function AskSite() {
  const t = useTranslations("askSite");
  const locale = useLocale();
  const uid = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const consentPending = useConsentPending();
  const [status, setStatus] = useState<AskStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<ChatMessage[]>([]);
  const [restored, setRestored] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  const [span, setSpan] = useState(60);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let current = true;
    askSiteStatus().then((found) => {
      if (!current || !found?.enabled) return;
      setStatus(found);
      setThread(loadThread());
      setRestored(true);
    });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (restored) saveThread(thread);
  }, [thread, restored]);

  useEffect(() => {
    if (!open) {
      if (refocus.current) opener.current?.focus();
      refocus.current = false;
      return;
    }
    field.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      refocus.current = true;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: "end" });
  }, [open, thread, busy]);

  useEffect(() => {
    if (until <= 0) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [until]);

  useEffect(() => {
    const area = field.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight + 4, 116)}px`;
  }, [text, open]);

  if (!status || (consentPending && !open)) return null;
  const helper: AskHelper | null = readHelper(status.data, locale);
  const examples: AskExamples = readExamples(status.data, locale);
  const name = helper?.name ?? t("fallbackName");
  const max = status.maxLength || ASK_QUESTION_MAX;
  const waitFor = until > 0 && now > 0 ? secondsLeft(until, now) : 0;

  function wait(seconds: number) {
    if (seconds <= 0) return;
    setSpan(Math.max(seconds, 1));
    setUntil(deadline(seconds));
  }

  async function send(raw: string) {
    if (busy || waitFor > 0) return;
    const check = checkQuestion(raw, max);
    if (!check.ok) return;
    setText("");
    setBusy(true);
    setThread((current) => addMessage(current, { kind: "question", text: check.question }));
    const outcome = await askSiteQuestion(check.question, locale);
    setBusy(false);
    if (outcome.state === "reply") {
      setThread((current) => addMessage(current, replyMessage(outcome.reply)));
      wait(outcome.reply.cooldown);
    } else if (outcome.state === "wait") {
      setThread((current) => addMessage(current, { kind: "wait", text: "", seconds: outcome.seconds }));
      wait(outcome.seconds);
    } else if (outcome.state === "off") {
      setThread((current) => addMessage(current, { kind: "resting", text: "" }));
    } else {
      setThread((current) => addMessage(current, { kind: "failed", text: outcome.message }));
    }
    field.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(text);
  }

  function close() {
    refocus.current = true;
    setOpen(false);
  }

  const starterText = (starter: string) =>
    t(`starters.${starter as "gifts"}`, { neighbor: examples.neighbor ?? "", creature: examples.creature ?? "" });
  const lines = (message: ChatMessage): string[] => {
    if (message.kind === "uncovered") return [t("uncovered")];
    if (message.kind === "resting") return [t("resting")];
    if (message.kind === "failed") return [message.text || t("failed")];
    return answerParagraphs(message.text);
  };
  const tooLong = Array.from(text.trim()).length > max;
  const idle = !text.trim() || tooLong || busy;

  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? t("close") : t("open", { name })}
        aria-expanded={open}
        aria-controls={`${uid}-window`}
        className={cn(
          SPOT,
          "size-[3.75rem] cursor-pointer rounded-full border-[3px] border-paper bg-tile-pink p-0 shadow-[0_4px_0_var(--edge)] transition-transform duration-150 hover:scale-105 active:scale-95 motion-reduce:transition-none",
          !open && "motion-safe:animate-[ask-bob_3.2s_ease-in-out_infinite]",
        )}
      >
        <Face helper={helper} className="size-full text-title" />
        <span
          aria-hidden
          className="absolute -top-1.5 -right-1.5 inline-flex size-6 items-center justify-center rounded-full border-2 border-paper bg-highlight font-display text-small leading-none font-extrabold text-highlight-ink"
        >
          {open ? "×" : "?"}
        </span>
      </button>

      {open && (
        <section
          id={`${uid}-window`}
          role="dialog"
          aria-labelledby={`${uid}-title`}
          className={cn(
            WINDOW,
            "on-sheet flex flex-col rounded-[1.5rem] border-[3px] border-panel-edge bg-sheet text-ink shadow-[0_6px_0_var(--edge)]",
          )}
        >
          <span
            aria-hidden
            className="absolute right-6 -bottom-[0.7rem] size-5 rotate-45 rounded-[0.3rem] border-r-[3px] border-b-[3px] border-panel-edge bg-sheet xl:right-5"
          />
          <header className="flex flex-none items-center gap-2 rounded-t-[1.3rem] border-b-[3px] border-dotted border-line bg-panel px-3 py-2">
            <Face helper={helper} className="size-10 flex-none border-2 border-paper" />
            <h2 id={`${uid}-title`} className="min-w-0 flex-1 truncate font-display text-lead font-extrabold">
              {name}
            </h2>
            <button
              type="button"
              onClick={() => setThread([])}
              disabled={thread.length === 0}
              aria-label={t("clear")}
              title={t("clear")}
              className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-raise disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <Eraser aria-hidden className="size-5" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={t("close")}
              className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-raise"
            >
              <X aria-hidden className="size-5" strokeWidth={2.6} />
            </button>
          </header>

          <div
            role="log"
            aria-live="polite"
            aria-label={t("thread", { name })}
            className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 py-3"
          >
            <div className="flex items-end gap-2">
              <Face helper={helper} className="size-7 flex-none" />
              <p className="max-w-[85%] rounded-[1.1rem] rounded-bl-[0.35rem] border-2 border-line bg-paper px-3 py-2 text-small break-words">
                {t("greeting", { name })}
              </p>
            </div>
            {thread.length === 0 && (
              <ul className="flex flex-col items-start gap-1.5 pl-9">
                {startersFor(examples).map((starter) => (
                  <li key={starter}>
                    <button
                      type="button"
                      disabled={busy || waitFor > 0}
                      onClick={() => void send(starterText(starter))}
                      className="min-h-11 cursor-pointer rounded-full border-2 border-line-strong bg-chip px-3.5 py-1.5 text-left text-small font-bold transition-colors duration-150 hover:bg-raise disabled:cursor-default disabled:opacity-60"
                    >
                      {starterText(starter)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {thread.map((message) => {
              if (message.kind === "question") {
                return (
                  <div key={message.id} className="flex justify-end">
                    <p className="max-w-[85%] rounded-[1.1rem] rounded-br-[0.35rem] bg-tile-blue px-3 py-2 text-small break-words">
                      <span className="sr-only">{t("you")} </span>
                      {message.text}
                    </p>
                  </div>
                );
              }
              if (message.kind === "wait") {
                return (
                  <p key={message.id} className="px-6 text-center text-fine text-muted">
                    {t("waitLine", { seconds: message.seconds })}
                  </p>
                );
              }
              return (
                <div key={message.id} className="flex flex-col gap-1.5">
                  <div className="flex items-end gap-2">
                    <Face helper={helper} className="size-7 flex-none" />
                    <div className="flex max-w-[85%] min-w-0 flex-col gap-1.5 rounded-[1.1rem] rounded-bl-[0.35rem] border-2 border-line bg-paper px-3 py-2 text-small break-words">
                      <span className="sr-only">{name}: </span>
                      {lines(message).map((line, at) => (
                        <p key={at}>{line}</p>
                      ))}
                    </div>
                  </div>
                  <div className="pl-9">
                    {message.sources.length > 0 && (
                      <div>
                        <p className="text-fine font-extrabold text-muted">{t("sources")}</p>
                        <ul className="mt-1 flex flex-wrap gap-1.5">
                          {message.sources.map((source) => (
                            <li key={source.href} className="min-w-0">
                              <Link
                                href={source.href}
                                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border-2 border-line bg-chip px-2.5 py-1 text-fine font-bold transition-colors duration-150 hover:border-line-strong"
                              >
                                <FileText aria-hidden className="size-3.5 flex-none" strokeWidth={2.4} />
                                <span className="min-w-0 truncate">{source.title}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {busy && (
              <div className="flex items-end gap-2">
                <Face helper={helper} className="size-7 flex-none" />
                <p className="rounded-[1.1rem] rounded-bl-[0.35rem] border-2 border-line bg-paper px-3 py-1.5 text-small">
                  <span className="sr-only">{t("thinking")}</span>
                  <Dots />
                </p>
              </div>
            )}
            <div ref={bottom} />
          </div>

          <form onSubmit={submit} noValidate className="flex flex-none items-end gap-2 border-t-[3px] border-dotted border-line px-3 pt-2.5">
            <label htmlFor={`${uid}-question`} className="sr-only">
              {t("label")}
            </label>
            <textarea
              id={`${uid}-question`}
              ref={field}
              value={text}
              rows={1}
              maxLength={max + 50}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              aria-invalid={tooLong || undefined}
              placeholder={t("placeholder", { name })}
              className="min-h-11 w-full min-w-0 flex-1 resize-none rounded-[1.25rem] border-2 border-line bg-paper px-3.5 py-2.5 text-base leading-snug text-ink placeholder:text-muted hover:border-line-strong sm:text-small"
            />
            <button
              type="submit"
              disabled={idle || waitFor > 0}
              aria-label={waitFor > 0 ? t("waitLabel", { seconds: waitFor }) : t("send")}
              className="relative inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-action text-action-ink transition-transform duration-150 hover:brightness-110 active:scale-95 disabled:cursor-default disabled:bg-panel-edge disabled:text-muted disabled:hover:brightness-100"
            >
              {waitFor > 0 ? (
                <>
                  <svg aria-hidden viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90">
                    <circle cx="22" cy="22" r="19" fill="none" stroke="var(--line)" strokeWidth="4" />
                    <circle
                      cx="22"
                      cy="22"
                      r="19"
                      fill="none"
                      stroke="var(--action-deep)"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={RING}
                      strokeDashoffset={ringOffset(waitFor, span, RING)}
                    />
                  </svg>
                  <span className="relative text-fine font-extrabold text-ink tabular-nums">{waitFor}</span>
                </>
              ) : (
                <ArrowUp aria-hidden className="size-5" strokeWidth={3} />
              )}
            </button>
          </form>
          <p className="flex-none px-3.5 pt-1.5 pb-2.5 text-micro leading-snug text-muted">
            {tooLong ? t("tooLong", { count: max }) : t("note")}
          </p>
        </section>
      )}
    </>
  );
}
