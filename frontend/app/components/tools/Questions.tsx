"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { Button, EmptyState, LeafHeading, TextInput, buttonClasses, inputClasses } from "@/app/components/ui";
import { BoardRules } from "@/app/components/tools/BoardRules";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  ApiError,
  editorApi,
  signInHref,
  type QuestionSummary,
  type QuestionThread,
} from "@/lib/editor-api";
import { textLength } from "@/lib/friend-card";
import {
  QUESTIONS_PATH,
  QUESTION_BODY_MAX,
  QUESTION_TITLE_MAX,
  checkBody,
  checkQuestion,
  questionHref,
  tidyBody,
  type QuestionError,
} from "@/lib/questions";

const SEARCH_DELAY = 350;
const OWN_ERRORS = ["title", "titleLong", "body", "bodyLong"];

function useWhen(): (stamp: string) => string {
  const format = useSiteFormatter();
  return (stamp) => format.dateTime(new Date(stamp), { month: "short", day: "numeric", year: "numeric" });
}

function useErrors() {
  const t = useTranslations("questions");
  const fb = useTranslations("friendBoard");
  return {
    check: (error: QuestionError) =>
      OWN_ERRORS.includes(error) ? t(`errors.${error as "title"}`) : fb(`errors.${error as "link"}`),
    api: (error: unknown) => {
      if (!(error instanceof ApiError)) return fb("errors.failed");
      if (error.status === 429) return fb("errors.slow");
      if (error.status === 401) return fb("errors.signedOut");
      if (error.status === 422) return error.message || fb("errors.refused");
      return fb("errors.failed");
    },
  };
}

function BodyField({
  label,
  value,
  onChange,
  invalid,
  rows = 5,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  rows?: number;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
      <span className="flex items-baseline justify-between gap-2">
        {label}
        <span className="text-fine font-bold text-muted tabular-nums">
          {textLength(tidyBody(value))}/{QUESTION_BODY_MAX}
        </span>
      </span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        maxLength={QUESTION_BODY_MAX * 3}
        aria-invalid={invalid || undefined}
        className={cn(inputClasses(), "h-auto rounded-ctl! py-2.5 leading-normal sm:h-auto")}
        required
      />
    </label>
  );
}

function SignIn({ lead, next }: { lead: string; next: string }) {
  const fb = useTranslations("friendBoard");
  return (
    <div className="flex flex-col items-start gap-2.5">
      <p className="max-w-measure text-small">{lead}</p>
      <a rel="nofollow" href={signInHref(next)} className={buttonClasses()}>
        {fb("signIn")}
      </a>
    </div>
  );
}

function AskForm() {
  const t = useTranslations("questions");
  const fb = useTranslations("friendBoard");
  const errors = useErrors();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ text: string; field?: "title" | "body" } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkQuestion(title, body);
    if (!check.ok) {
      setWrong({ text: errors.check(check.error), field: check.field });
      return;
    }
    setBusy(true);
    try {
      const saved = await editorApi.askQuestion({ title: check.title, body: check.body });
      router.push(questionHref(saved.question.id));
    } catch (error) {
      setWrong({ text: errors.api(error) });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
        <span className="flex items-baseline justify-between gap-2">
          {t("titleLabel")}
          <span className="text-fine font-bold text-muted tabular-nums">
            {textLength(title.trim())}/{QUESTION_TITLE_MAX}
          </span>
        </span>
        <TextInput
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={QUESTION_TITLE_MAX * 3}
          autoComplete="off"
          aria-invalid={wrong?.field === "title" || undefined}
          required
        />
      </label>
      <BodyField label={t("bodyLabel")} value={body} onChange={setBody} invalid={wrong?.field === "body"} />
      {wrong && <Notice tone="error">{wrong.text}</Notice>}
      <div>
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? fb("saving") : t("post")}
        </Button>
      </div>
    </form>
  );
}

export function QuestionList() {
  const t = useTranslations("questions");
  const fb = useTranslations("friendBoard");
  const when = useWhen();
  const uid = useId();
  const account = useAccount({ eager: true });
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState({ q: "", stamp: 0 });
  const [loaded, setLoaded] = useState<{
    query: { q: string; stamp: number };
    questions: QuestionSummary[] | null;
    more: boolean;
  } | null>(null);
  const [extra, setExtra] = useState<{ key: object; questions: QuestionSummary[]; more: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => (current.q === typed.trim() ? current : { ...current, q: typed.trim() }));
    }, SEARCH_DELAY);
    return () => window.clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let current = true;
    editorApi
      .questions({ q: query.q })
      .then((list) => {
        if (current) setLoaded({ query, questions: list.questions, more: list.more });
      })
      .catch(() => {
        if (current) setLoaded({ query, questions: null, more: false });
      });
    return () => {
      current = false;
    };
  }, [query]);

  const waiting = loaded?.query !== query;
  const first = loaded?.questions ?? null;
  const added = extra && loaded && extra.key === loaded ? extra : null;
  const questions = first ? [...first, ...(added?.questions ?? [])] : null;
  const more = added ? added.more : (loaded?.more ?? false);
  const bare = Boolean(questions && questions.length === 0 && !waiting && !loaded?.query.q && !typed);

  async function showMore() {
    if (!loaded || !questions) return;
    setLoadingMore(true);
    try {
      const next = await editorApi.questions({ q: loaded.query.q, offset: questions.length });
      setExtra({
        key: loaded,
        questions: [...(added?.questions ?? []), ...next.questions],
        more: next.more,
      });
    } catch {
      setExtra({ key: loaded, questions: added?.questions ?? [], more: false });
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <BoardRules title={fb("rulesTitle")} rules={[t("rules.plain"), t("rules.name"), t("rules.kind")]} />

      <section aria-labelledby={`${uid}-list`} className="flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-list`}
          title={t("title")}
          tone="neighbors"
          className="mb-0"
          action={
            <a href={`#${uid}-ask`} className="link inline-flex min-h-11 items-center font-bold">
              {t("ask")}
            </a>
          }
        />
        <label className={cn("flex min-w-0 flex-col gap-1 text-fine font-bold sm:max-w-[24rem]", bare && "hidden")}>
          {t("search")}
          <TextInput
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder={t("searchHint")}
          />
        </label>
        {!loaded && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !first && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {fb("unreachable")}
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11"
              onClick={() => setQuery({ ...query, stamp: query.stamp + 1 })}
            >
              {fb("retry")}
            </Button>
          </div>
        )}
        {questions && questions.length === 0 && !waiting && (
          <EmptyState
            mark="question"
            action={
              loaded?.query.q ? (
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => {
                    setTyped("");
                    setQuery({ ...query, q: "" });
                  }}
                >
                  {fb("showAll")}
                </Button>
              ) : account.status === "signedOut" ? (
                <a rel="nofollow" href={signInHref(QUESTIONS_PATH)} className={buttonClasses({ size: "compact" })}>
                  {fb("signIn")}
                </a>
              ) : (
                <a href={`#${uid}-ask`} className={buttonClasses({ size: "compact" })}>
                  {t("ask")}
                </a>
              )
            }
          >
            {loaded?.query.q ? t("emptySearch") : t("empty")}
          </EmptyState>
        )}
        {questions && questions.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn("flex flex-col gap-2 transition-opacity duration-150", waiting && "opacity-60")}
          >
            {questions.map((question) => (
              <li key={question.id} className="panel min-w-0 p-3">
                <h3 className="text-small leading-snug break-words sm:text-base">
                  <Link href={questionHref(question.id)} className="link">
                    {question.title}
                  </Link>
                </h3>
                <p className="mt-0.5 text-fine text-muted">
                  {t("askedBy", { name: question.author, date: when(question.askedAt) })} ·{" "}
                  {t("replies", { count: question.replies })}
                </p>
              </li>
            ))}
          </ul>
        )}
        {questions && more && (
          <div>
            <Button variant="secondary" className="min-h-11" disabled={loadingMore} onClick={showMore}>
              {t("more")}
            </Button>
          </div>
        )}
      </section>

      <section
        id={`${uid}-ask`}
        aria-labelledby={`${uid}-ask-title`}
        className="panel flex scroll-mt-[calc(var(--spacing-header)+1rem)] flex-col gap-3"
      >
        <h2 id={`${uid}-ask-title`}>{t("ask")}</h2>
        {(account.status === "idle" || account.status === "loading") && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{fb("unavailable")}</p>}
        {account.status === "signedOut" && <SignIn lead={t("signInAsk")} next={QUESTIONS_PATH} />}
        {account.status === "signedIn" && <AskForm />}
      </section>
    </div>
  );
}

function ReplyForm({ questionId, onPosted }: { questionId: string; onPosted: () => void }) {
  const t = useTranslations("questions");
  const fb = useTranslations("friendBoard");
  const errors = useErrors();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkBody(body);
    if (!check.ok) {
      setWrong(errors.check(check.error === "body" ? "body" : check.error));
      return;
    }
    setBusy(true);
    try {
      await editorApi.replyToQuestion(questionId, check.text);
      setBody("");
      setWrong(null);
      onPosted();
    } catch (error) {
      setWrong(errors.api(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <BodyField label={t("replyLabel")} value={body} onChange={setBody} invalid={Boolean(wrong)} rows={4} />
      {wrong && <Notice tone="error">{wrong}</Notice>}
      <div>
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? fb("saving") : t("reply")}
        </Button>
      </div>
    </form>
  );
}

export function QuestionPage({ id }: { id: string }) {
  const t = useTranslations("questions");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const when = useWhen();
  const router = useRouter();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const admin = me?.role === "admin";
  const [stamp, setStamp] = useState(0);
  const [found, setFound] = useState<{ key: string; thread: QuestionThread | null; missing: boolean } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const key = `${id}:${me?.id ?? ""}:${stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .question(id)
      .then((thread) => {
        if (current) setFound({ key, thread, missing: false });
      })
      .catch((error: unknown) => {
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 422);
        if (current) setFound({ key, thread: null, missing });
      });
    return () => {
      current = false;
    };
  }, [id, key]);

  const reload = () => setStamp((value) => value + 1);

  async function act(run: () => Promise<unknown>, after: () => void) {
    try {
      await run();
      setFailed(false);
      after();
    } catch {
      setFailed(true);
    }
  }

  const back = (
    <p className="text-small">
      <Link href={QUESTIONS_PATH} className="link">
        {t("back")}
      </Link>
    </p>
  );

  if (!found) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        <p role="status" className="text-small text-muted">
          {t("loading")}
        </p>
      </div>
    );
  }
  if (!found.thread) {
    return (
      <div className="flex flex-col items-start gap-3">
        {back}
        <p role="alert">{found.missing ? t("notFound") : fb("unreachable")}</p>
        {!found.missing && (
          <Button variant="secondary" size="sm" className="min-h-11" onClick={reload}>
            {fb("retry")}
          </Button>
        )}
      </div>
    );
  }
  const { question, replies, full } = found.thread;

  return (
    <div className="flex flex-col gap-5">
      {back}
      <article className="flex flex-col gap-2">
        <h1 className="text-title break-words">{question.title}</h1>
        <p className="text-fine text-muted">
          {t("askedBy", { name: question.author, date: when(question.askedAt) })}
        </p>
        <p className="max-w-measure break-words whitespace-pre-line">{question.body}</p>
        {(question.mine || admin) && (
          <div>
            <ConfirmButton
              danger={!question.mine}
              label={question.mine ? records("delete") : fb("remove")}
              confirmLabel={question.mine ? fb("deleteYes") : fb("removeYes")}
              cancelLabel={fb("keep")}
              onConfirm={() => act(() => editorApi.deleteQuestion(question.id), () => router.push(QUESTIONS_PATH))}
            />
          </div>
        )}
      </article>

      {failed && <Notice tone="error">{t("deleteFailed")}</Notice>}

      <section className="flex flex-col gap-2">
        <h2>{t("replies", { count: replies.length })}</h2>
        {replies.length === 0 && <p className="text-small text-muted">{t("noReplies")}</p>}
        <ol className="flex flex-col gap-2">
          {replies.map((reply) => (
            <li key={reply.id} className="panel min-w-0 p-3">
              <p className="text-fine text-muted">
                <span className="font-extrabold text-ink">{reply.author}</span> · {when(reply.postedAt)}
              </p>
              <p className="mt-1 max-w-measure text-small break-words whitespace-pre-line">{reply.body}</p>
              {(reply.mine || admin) && (
                <div className="mt-1">
                  <ConfirmButton
                    danger={!reply.mine}
                    label={reply.mine ? records("delete") : fb("remove")}
                    confirmLabel={reply.mine ? fb("deleteYes") : fb("removeYes")}
                    cancelLabel={fb("keep")}
                    onConfirm={() => act(() => editorApi.deleteQuestionReply(reply.id), reload)}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="panel flex flex-col gap-3">
        {account.status === "signedOut" && <SignIn lead={t("signInReply")} next={questionHref(id)} />}
        {account.status === "unavailable" && <p className="text-small">{fb("unavailable")}</p>}
        {me && !full && <ReplyForm questionId={question.id} onPosted={reload} />}
        {me && full && <p className="text-small">{t("fullThread")}</p>}
      </section>
    </div>
  );
}
