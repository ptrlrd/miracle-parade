"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MessageCircleQuestion, X } from "lucide-react";
import { useConsentPending } from "@/app/components/analytics/analytics-store";
import { Button, inputClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  ASK_QUESTION_MAX,
  answerParagraphs,
  checkQuestion,
  secondsLeft,
  type AskReply,
  type AskStatus,
} from "@/lib/ask-site";
import { cn } from "@/lib/cn";
import { askSiteQuestion, askSiteStatus } from "@/lib/editor-api";

const PLACE =
  "fixed right-3 z-40 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+0.75rem)] xl:right-5 xl:bottom-5";

export function AskSite() {
  const t = useTranslations("askSite");
  const locale = useLocale();
  const uid = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);
  const consentPending = useConsentPending();
  const [status, setStatus] = useState<AskStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<AskReply | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let current = true;
    askSiteStatus().then((found) => {
      if (current && found?.enabled) setStatus(found);
    });
    return () => {
      current = false;
    };
  }, []);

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
    if (until <= 0) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  if (!status || (consentPending && !open)) return null;
  const max = status.maxLength || ASK_QUESTION_MAX;
  const waitFor = until > 0 && now > 0 ? secondsLeft(until, now) : 0;

  function close() {
    refocus.current = true;
    setOpen(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const check = checkQuestion(text, max);
    if (!check.ok) {
      setProblem(check.error === "long" ? t("tooLong", { count: max }) : t("empty"));
      return;
    }
    setBusy(true);
    setProblem(null);
    const outcome = await askSiteQuestion(check.question, locale);
    setBusy(false);
    if (outcome.state === "reply") {
      setReply(outcome.reply);
      if (outcome.reply.cooldown > 0) setUntil(Date.now() + outcome.reply.cooldown * 1000);
    } else if (outcome.state === "wait") {
      setUntil(Date.now() + outcome.seconds * 1000);
    } else if (outcome.state === "off") {
      setProblem(t("resting"));
    } else {
      setProblem(outcome.message || t("failed"));
    }
  }

  const shown =
    reply && (reply.kind === "uncovered" ? t("uncovered") : reply.kind === "resting" ? t("resting") : reply.answer);

  return (
    <>
      {!open && (
        <button
          ref={opener}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("open")}
          aria-haspopup="dialog"
          className={cn(
            PLACE,
            "inline-flex size-14 cursor-pointer items-center justify-center rounded-full border-[3px] border-paper bg-action text-action-ink shadow-[0_4px_0_var(--edge)] transition-transform duration-150 hover:scale-105 active:scale-95 motion-reduce:transition-none",
          )}
        >
          <MessageCircleQuestion aria-hidden className="size-7" strokeWidth={2.4} />
        </button>
      )}
      {open && (
        <section
          role="dialog"
          aria-labelledby={`${uid}-title`}
          className={cn(
            PLACE,
            "on-sheet flex max-h-[min(34rem,calc(100dvh-var(--spacing-tabbar)-env(safe-area-inset-bottom)-5rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto rounded-[1.25rem] border-[3px] border-line-strong bg-sheet p-3.5 text-ink shadow-[0_6px_0_var(--edge)] xl:max-h-[min(36rem,calc(100dvh-4rem))]",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id={`${uid}-title`} className="text-lead">
              {t("title")}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label={t("close")}
              className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-raise"
            >
              <X aria-hidden className="size-5" strokeWidth={2.6} />
            </button>
          </div>
          <form onSubmit={submit} noValidate className="flex flex-col gap-2">
            <label htmlFor={`${uid}-question`} className="text-small font-bold">
              {t("label")}
            </label>
            <textarea
              id={`${uid}-question`}
              ref={field}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              maxLength={max}
              placeholder={t("placeholder")}
              className={cn(inputClasses(), "h-auto rounded-ctl! py-2 leading-snug sm:h-auto")}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={busy || waitFor > 0} className="min-h-11">
                {busy ? t("asking") : t("send")}
              </Button>
              <span role="status" className="text-fine text-muted tabular-nums">
                {waitFor > 0 ? t("wait", { seconds: waitFor }) : ""}
              </span>
            </div>
          </form>
          {problem && (
            <p role="alert" className="text-small font-bold text-danger">
              {problem}
            </p>
          )}
          <div aria-live="polite" className="flex flex-col gap-2">
            {shown &&
              answerParagraphs(shown).map((line, at) => (
                <p key={at} className="text-small break-words">
                  {line}
                </p>
              ))}
            {reply && reply.sources.length > 0 && (
              <div>
                <h3 className="text-fine font-extrabold text-muted">{t("sources")}</h3>
                <ul className="mt-0.5 flex flex-col">
                  {reply.sources.map((source) => (
                    <li key={source.href}>
                      <Link href={source.href} className="link inline-flex min-h-9 items-center text-small break-words">
                        {source.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="text-fine text-muted">{t("note")}</p>
        </section>
      )}
    </>
  );
}
