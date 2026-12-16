"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp, Eraser, FileText, MessagesSquare, Smile, X } from "lucide-react";
import { useConsentPending } from "@/app/components/analytics/analytics-store";
import { Link } from "@/i18n/navigation";
import {
  CHAT_ID_STORAGE_KEY,
  CHAT_STORAGE_KEY,
  chatId,
  addMessage,
  markReported,
  FIXED_STARTERS,
  GREETING_STICKER,
  isGreeting,
  isSentSticker,
  pickSticker,
  pickStarter,
  SENT_STICKERS,
  STICKER_REPLY_DELAY,
  stickerUrl,
  type SentSticker,
  readPool,
  readHelper,
  readThread,
  replyMessage,
  ringOffset,
  supportExchange,
  type PoolStarter,
  type AskHelper,
  type ChatMessage,
} from "@/lib/ask-chat";
import { ASK_DOCK_ID, ASK_QUESTION_MAX, answerParagraphs, checkQuestion, secondsLeft, type AskStatus } from "@/lib/ask-site";
import { cn } from "@/lib/cn";
import { askSiteQuestion, askSiteStatus, askSiteSticker, askSiteSupport } from "@/lib/editor-api";
import { DISCORD_URL } from "@/lib/site";
import { AskReport } from "./AskReport";
import { KookooBig } from "./Kookoo";

const RING = 2 * Math.PI * 19;
const PHONE = "(max-width: 639px)";
const TOUCH = "(pointer: coarse)";
const SPOT =
  "fixed right-3 z-40 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+var(--ask-lift,1.75rem))] size-14 rounded-full border-[3px] border-paper shadow-[0_4px_0_var(--edge)] lg:right-5 lg:bottom-5";
const DOCKED = "relative ml-auto size-9 shrink-0 rounded-full border-2 border-bar-raise after:absolute after:-inset-1.5";
const WINDOW =
  "fixed inset-x-0 top-[var(--ask-top,0px)] z-50 h-[var(--ask-height,100dvh)] sm:inset-x-auto sm:top-[4.75rem] sm:right-3 sm:bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+6.25rem)] sm:z-40 sm:h-auto sm:w-[23.75rem] lg:top-auto lg:right-5 lg:bottom-24 lg:h-[min(35rem,calc(100dvh-11.25rem))]";
const CALM = "[-webkit-tap-highlight-color:transparent] touch-manipulation";

function subscribePhone(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function currentDock(): HTMLElement | null {
  return window.matchMedia(PHONE).matches ? document.getElementById(ASK_DOCK_ID) : null;
}

function noDock(): null {
  return null;
}

function matches(query: string): boolean {
  return typeof window !== "undefined" && window.matchMedia(query).matches;
}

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

function currentChat(): string | null {
  try {
    const found = chatId(window.sessionStorage.getItem(CHAT_ID_STORAGE_KEY), () => window.crypto.randomUUID());
    if (found) window.sessionStorage.setItem(CHAT_ID_STORAGE_KEY, found);
    return found;
  } catch {
    return null;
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
  const log = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const consentPending = useConsentPending();
  const dock = useSyncExternalStore(subscribePhone, currentDock, noDock);
  const [status, setStatus] = useState<AskStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<ChatMessage[]>([]);
  const [restored, setRestored] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  const [span, setSpan] = useState(60);
  const [now, setNow] = useState(0);
  const [roll, setRoll] = useState(0);
  const [picking, setPicking] = useState(false);
  const [stickerPending, setStickerPending] = useState(false);
  const stickerToggle = useRef<HTMLButtonElement>(null);
  const stickerPanel = useRef<HTMLDivElement>(null);
  const stickerTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(stickerTimer.current), []);

  useEffect(() => {
    if (!picking) return;
    stickerPanel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setPicking(false);
      stickerToggle.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (stickerPanel.current?.contains(target) || stickerToggle.current?.contains(target)) return;
      setPicking(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [picking]);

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
    if (!matches(TOUCH)) field.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      refocus.current = true;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const area = log.current;
    if (open && area) area.scrollTop = area.scrollHeight;
  }, [open, thread, busy, stickerPending]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const view = window.visualViewport;
    const phone = window.matchMedia(PHONE);
    let frame = 0;
    const fit = () => {
      frame = 0;
      root.classList.toggle("ask-open-phone", phone.matches);
      if (!view || !phone.matches) {
        root.style.removeProperty("--ask-height");
        root.style.removeProperty("--ask-top");
        return;
      }
      root.style.setProperty("--ask-height", `${Math.round(view.height)}px`);
      root.style.setProperty("--ask-top", `${Math.round(view.offsetTop)}px`);
      const area = log.current;
      if (area) area.scrollTop = area.scrollHeight;
    };
    const queue = () => {
      if (!frame) frame = window.requestAnimationFrame(fit);
    };
    fit();
    view?.addEventListener("resize", queue);
    view?.addEventListener("scroll", queue);
    phone.addEventListener("change", queue);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      view?.removeEventListener("resize", queue);
      view?.removeEventListener("scroll", queue);
      phone.removeEventListener("change", queue);
      root.classList.remove("ask-open-phone");
      root.style.removeProperty("--ask-height");
      root.style.removeProperty("--ask-top");
    };
  }, [open]);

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
  const featured: PoolStarter | null = pickStarter(readPool(status.data, locale), roll);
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
    if (isGreeting(check.question)) {
      greet(check.question);
      return;
    }
    setBusy(true);
    setThread((current) => addMessage(current, { kind: "question", text: check.question }));
    const outcome = await askSiteQuestion(check.question, locale, currentChat());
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
    if (!matches(TOUCH)) field.current?.focus();
  }

  function greet(said: string) {
    setThread((current) =>
      addMessage(addMessage(current, { kind: "question", text: said }), { kind: "answer", text: t("greetReply") }),
    );
    window.clearTimeout(stickerTimer.current);
    stickerTimer.current = window.setTimeout(() => {
      setThread((current) => addMessage(current, { kind: "stickerReply", text: GREETING_STICKER }));
    }, STICKER_REPLY_DELAY);
  }

  function support() {
    setThread((current) => supportExchange(current, t("starters.support")));
    askSiteSupport(locale, currentChat());
  }

  function sendSticker(sticker: SentSticker) {
    if (stickerPending || busy) return;
    setPicking(false);
    stickerToggle.current?.focus();
    setThread((current) => addMessage(current, { kind: "sticker", text: sticker }));
    askSiteSticker(sticker, locale);
    setStickerPending(true);
    stickerTimer.current = window.setTimeout(() => {
      setStickerPending(false);
      setThread((current) => addMessage(current, { kind: "stickerReply", text: pickSticker(Math.random()) }));
    }, STICKER_REPLY_DELAY);
  }

  function clearThread() {
    window.clearTimeout(stickerTimer.current);
    setStickerPending(false);
    setThread([]);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(text);
  }

  function close() {
    refocus.current = true;
    setPicking(false);
    setOpen(false);
  }

  const stickerName = (sticker: string) => (isSentSticker(sticker) ? t(`stickerNames.${sticker}`) : t("sticker"));

  const featuredText = featured
    ? t(`starters.${featured.kind}`, { neighbor: featured.name, creature: featured.name, recipe: featured.name })
    : "";
  const questions = [...(featuredText ? [featuredText] : []), ...FIXED_STARTERS.map((key) => t(`starters.${key}`))];
  const lines = (message: ChatMessage): string[] => {
    if ((message.kind === "uncovered" || message.kind === "declined") && !message.text) return [t("uncovered")];
    if (message.kind === "resting") return [t("resting")];
    if (message.kind === "failed") return [message.text || t("failed")];
    if (message.kind === "support") return [t("support")];
    return answerParagraphs(message.text);
  };
  const tooLong = Array.from(text.trim()).length > max;
  const idle = !text.trim() || tooLong || busy;

  const launcher = (
    <button
      ref={opener}
      type="button"
      onClick={() => {
        if (open) {
          close();
          return;
        }
        setRoll(Math.random());
        setOpen(true);
      }}
      aria-label={open ? t("close") : t("open", { name })}
      aria-expanded={open}
      aria-controls={`${uid}-window`}
      className={cn(
        dock ? DOCKED : SPOT,
        CALM,
        "cursor-pointer bg-tile-pink p-0 transition-transform duration-150 hover:scale-105 active:scale-95 motion-reduce:transition-none",
        !dock && (open ? "max-sm:hidden" : "motion-safe:animate-[ask-bob_3.2s_ease-in-out_infinite]"),
      )}
    >
      <Face helper={helper} className={cn("on-sheet size-full", dock ? "text-lead" : "text-headline")} />
      {!dock && (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 inline-flex size-6 items-center justify-center rounded-full border-2 border-paper bg-ask-badge font-display text-small leading-none font-extrabold text-ask-badge-ink"
        >
          {open ? "×" : "?"}
        </span>
      )}
    </button>
  );

  return (
    <>
      {dock ? createPortal(launcher, dock) : launcher}

      {open && (
        <section
          id={`${uid}-window`}
          role="dialog"
          aria-labelledby={`${uid}-title`}
          className={cn(
            WINDOW,
            CALM,
            "on-sheet flex flex-col border-panel-edge bg-sheet text-ink sm:rounded-[1.5rem] sm:border-[3px] sm:shadow-[0_6px_0_var(--edge)]",
          )}
        >
          <span
            aria-hidden
            className="absolute right-[1.125rem] -bottom-[0.7rem] hidden size-5 rotate-45 rounded-[0.3rem] border-r-[3px] border-b-[3px] border-panel-edge bg-sheet sm:block"
          />
          <header className="flex flex-none items-center gap-2 border-b-[3px] border-dotted border-line bg-panel px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 sm:rounded-t-[1.3rem] sm:pt-2">
            <Face helper={helper} className="size-10 flex-none border-2 border-paper" />
            <div className="min-w-0 flex-1">
              <h2 id={`${uid}-title`} className="truncate font-display text-lead leading-tight font-extrabold">
                {name}
              </h2>
              <p className="truncate text-fine leading-tight text-muted">{t("show")}</p>
            </div>
            <button
              type="button"
              onClick={clearThread}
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

          <div className="relative flex min-h-0 flex-1 flex-col">
            {thread.length === 0 && (
              <KookooBig className="kookoo-big pointer-events-none absolute bottom-2 left-1/2 h-auto w-36 -translate-x-1/2" />
            )}
          <div
            ref={log}
            role="log"
            aria-live="polite"
            aria-label={t("thread", { name })}
            className="relative flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 py-3"
          >
            <div className="flex items-end gap-2">
              <Face helper={helper} className="size-7 flex-none" />
              <p className="max-w-[85%] rounded-[1.1rem] rounded-bl-[0.35rem] border-2 border-line bg-paper px-3 py-2 text-small break-words">
                {t("greeting")}
              </p>
            </div>
            {thread.length === 0 && (
              <ul className="flex flex-col items-start gap-1.5 pl-9">
                {questions.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      disabled={busy || waitFor > 0}
                      onClick={() => void send(question)}
                      className="min-h-11 cursor-pointer rounded-full border-2 border-line-strong bg-chip px-3.5 py-1.5 text-left text-small font-bold transition-colors duration-150 hover:bg-raise active:bg-raise disabled:cursor-default disabled:opacity-60"
                    >
                      {question}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={support}
                    className="min-h-11 cursor-pointer rounded-full border-2 border-line-strong bg-chip px-3.5 py-1.5 text-left text-small font-bold transition-colors duration-150 hover:bg-raise active:bg-raise"
                  >
                    {t("starters.support")}
                  </button>
                </li>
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
              if (message.kind === "sticker") {
                return (
                  <div key={message.id} className="flex justify-end">
                    <p>
                      <span className="sr-only">{t("you")} </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={stickerUrl(message.text)}
                        alt={stickerName(message.text)}
                        width={80}
                        height={80}
                        decoding="async"
                        className="size-20 object-contain"
                      />
                    </p>
                  </div>
                );
              }
              if (message.kind === "stickerReply") {
                return (
                  <div key={message.id} className="flex items-end gap-2">
                    <Face helper={helper} className="size-7 flex-none" />
                    <p>
                      <span className="sr-only">{name}: </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={stickerUrl(message.text)}
                        alt={stickerName(message.text)}
                        width={80}
                        height={80}
                        decoding="async"
                        className="size-20 object-contain"
                      />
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
                    {message.kind === "support" && (
                      <a
                        href={DISCORD_URL}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 border-line-strong bg-chip px-3.5 py-1.5 text-small font-bold transition-colors duration-150 hover:bg-raise active:bg-raise"
                      >
                        <MessagesSquare aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
                        <span className="min-w-0 break-words">{t("supportLink")}</span>
                      </a>
                    )}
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
                    {message.report && (
                      <AskReport
                        token={message.report}
                        reported={message.reported}
                        onReported={() => setThread((current) => markReported(current, message.id))}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            {(busy || stickerPending) && (
              <div className="flex items-end gap-2">
                <Face helper={helper} className="size-7 flex-none" />
                <p className="rounded-[1.1rem] rounded-bl-[0.35rem] border-2 border-line bg-paper px-3 py-1.5 text-small">
                  <span className="sr-only">{t("thinking")}</span>
                  <Dots />
                </p>
              </div>
            )}
          </div>
          </div>

          <form onSubmit={submit} noValidate className="relative flex flex-none items-end gap-2 border-t-[3px] border-dotted border-line px-3 pt-2.5">
            {picking && (
              <div
                ref={stickerPanel}
                id={`${uid}-stickers`}
                role="group"
                aria-label={t("stickers")}
                className="absolute bottom-full left-2 z-10 mb-2 grid max-w-[calc(100%-1rem)] grid-cols-5 gap-1 rounded-[1.25rem] border-2 border-bar-raise bg-bar p-2 shadow-[0_4px_0_var(--edge)]"
              >
                {SENT_STICKERS.map((sticker) => (
                  <button
                    key={sticker}
                    type="button"
                    disabled={stickerPending || busy}
                    onClick={() => sendSticker(sticker)}
                    aria-label={stickerName(sticker)}
                    title={stickerName(sticker)}
                    className="inline-flex size-12 cursor-pointer items-center justify-center rounded-[0.9rem] transition-transform duration-150 hover:bg-bar-raise active:scale-95 disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent motion-reduce:transition-none sm:size-[3.25rem]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={stickerUrl(sticker)}
                      alt=""
                      width={44}
                      height={44}
                      decoding="async"
                      className="size-10 object-contain sm:size-11"
                    />
                  </button>
                ))}
              </div>
            )}
            <button
              ref={stickerToggle}
              type="button"
              onClick={() => setPicking(!picking)}
              aria-label={t("sendSticker")}
              title={t("sendSticker")}
              aria-expanded={picking}
              aria-controls={`${uid}-stickers`}
              className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-2 border-line-strong bg-chip text-ink transition-colors duration-150 hover:bg-raise active:bg-raise aria-expanded:bg-raise"
            >
              <Smile aria-hidden className="size-5" strokeWidth={2.4} />
            </button>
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
              onMouseDown={(event) => event.preventDefault()}
              aria-label={waitFor > 0 ? t("waitLabel", { seconds: waitFor }) : t("send")}
              className="action-edge relative inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-action text-action-ink transition-transform duration-150 hover:brightness-110 active:scale-95 disabled:cursor-default disabled:bg-panel-edge disabled:text-muted disabled:shadow-none disabled:hover:brightness-100"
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
          <p className="flex-none px-3.5 pt-1.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-micro leading-snug text-muted sm:pb-2.5">
            {tooLong ? (
              t("tooLong", { count: max })
            ) : (
              <>
                {t("note")}{" "}
                <Link href="/privacy#askSite" onClick={close} className="link font-bold whitespace-nowrap">
                  {t("saved")}
                </Link>
              </>
            )}
          </p>
        </section>
      )}
    </>
  );
}
