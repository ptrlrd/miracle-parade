"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Flag, MessageCircle, Reply, Trash2 } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { Button, LeafHeading, inputClasses } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import { COMMENT_MAX, creatorHref, threadComments, type BlueprintComment } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { editorApi, signInHref } from "@/lib/editor-api";
import { CreatorProfileForm, useApiError } from "./SocialParts";
import { useSocial } from "./social-store";

function Composer({
  onSend,
  busy,
  placeholder,
  autoFocus = false,
  onCancel,
}: {
  onSend: (text: string) => Promise<boolean>;
  busy: boolean;
  placeholder: string;
  autoFocus?: boolean;
  onCancel?: () => void;
}) {
  const t = useTranslations("blueprintSocial");
  const [text, setText] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    if (await onSend(text)) setText("");
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={COMMENT_MAX * 2}
        rows={2}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(inputClasses(), "min-h-20 py-2")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" className="min-h-11" disabled={busy || !text.trim()}>
          {t("post")}
        </Button>
        {onCancel && (
          <Button type="button" variant="quiet" size="sm" className="min-h-11" onClick={onCancel}>
            {t("cancel")}
          </Button>
        )}
        <span className="ms-auto text-fine text-muted tabular-nums">
          {text.trim().length}/{COMMENT_MAX}
        </span>
      </div>
    </form>
  );
}

export function BlueprintComments({ blueprintId, ownerHandle }: { blueprintId: string; ownerHandle: string | null }) {
  const t = useTranslations("blueprintSocial");
  const uid = useId();
  const format = useSiteFormatter();
  const pathname = usePathname();
  const account = useAccount({ eager: true });
  const social = useSocial({ eager: true });
  const errorText = useApiError();
  const [comments, setComments] = useState<BlueprintComment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());

  useEffect(() => {
    let current = true;
    editorApi
      .blueprintComments(blueprintId)
      .then((found) => current && setComments(found.comments))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [blueprintId]);

  const me = social.status === "ready" ? social.me.profile : null;
  const admin = account.status === "signedIn" && account.me.user.role === "admin";
  const ownsBlueprint = Boolean(me && ownerHandle && me.handle === ownerHandle);

  async function send(text: string, parentId: string | null): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      const saved = (await editorApi.commentOnBlueprint(blueprintId, text, parentId)).comment;
      setComments((all) => [...(all ?? []), saved]);
      setReplyTo(null);
      return true;
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await editorApi.deleteComment(id);
      setComments((all) => (all ?? []).filter((each) => each.id !== id && each.parentId !== id));
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function report(id: string) {
    setBusy(true);
    try {
      await editorApi.reportComment(id);
      setReported(new Set([...reported, id]));
      setNotice({ tone: "done", text: t("commentReported") });
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  function when(at: string) {
    return format.dateTime(new Date(at), { dateStyle: "medium" });
  }

  function Entry({ comment, reply }: { comment: BlueprintComment; reply: boolean }) {
    const mine = Boolean(me && comment.by && comment.by.handle === me.handle);
    return (
      <div className={cn("flex flex-col gap-1 rounded-ctl bg-panel px-3 py-2.5", reply && "ms-6 sm:ms-10")}>
        <p className="flex flex-wrap items-baseline gap-x-2 text-fine">
          {comment.by ? (
            <Link href={creatorHref(comment.by.handle)} className="link font-extrabold">
              {comment.by.name}
            </Link>
          ) : (
            <span className="font-extrabold">{t("someone")}</span>
          )}
          {comment.by && comment.by.handle === ownerHandle && (
            <span className="rounded-full bg-tile-green px-2 text-fine font-extrabold text-ink">{t("maker")}</span>
          )}
          <time dateTime={comment.at} className="text-muted">
            {when(comment.at)}
          </time>
        </p>
        <p className="text-small break-words whitespace-pre-line">{comment.body}</p>
        <div className="-ms-2 flex flex-wrap items-center gap-1">
          {me && !reply && (
            <Button variant="quiet" size="sm" className="min-h-9" onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}>
              <Reply aria-hidden className="size-3.5" strokeWidth={2.6} />
              {t("reply")}
            </Button>
          )}
          {(mine || ownsBlueprint || admin) && (
            <Button variant="quiet" size="sm" className="min-h-9" disabled={busy} onClick={() => remove(comment.id)}>
              <Trash2 aria-hidden className="size-3.5" strokeWidth={2.6} />
              {t("delete")}
            </Button>
          )}
          {social.status === "ready" && !mine && !reported.has(comment.id) && (
            <Button variant="quiet" size="sm" className="min-h-9 text-danger!" disabled={busy} onClick={() => report(comment.id)}>
              <Flag aria-hidden className="size-3.5" strokeWidth={2.6} />
              {t("report")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const threads = comments ? threadComments(comments) : [];
  return (
    <section aria-labelledby={`${uid}-comments`} className="mt-8">
      <LeafHeading
        id={`${uid}-comments`}
        title={t("comments")}
        tone="furniture"
        variant="article"
        count={comments?.length}
      />
      <div className="flex max-w-measure flex-col gap-3">
        {failed && <p className="text-small text-muted">{t("commentsUnreachable")}</p>}
        {comments && comments.length === 0 && (
          <p className="flex items-center gap-2 text-small text-muted">
            <MessageCircle aria-hidden className="size-4" strokeWidth={2.4} />
            {t("noComments")}
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {threads.map(({ top, replies }) => (
            <li key={top.id} className="flex flex-col gap-2">
              <Entry comment={top} reply={false} />
              {replies.map((each) => (
                <Entry key={each.id} comment={each} reply />
              ))}
              {replyTo === top.id && me && (
                <div className="ms-6 sm:ms-10">
                  <Composer
                    busy={busy}
                    autoFocus
                    placeholder={t("replyTo", { name: top.by?.name ?? t("someone") })}
                    onSend={(text) => send(text, top.id)}
                    onCancel={() => setReplyTo(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        {social.status === "signedOut" && (
          <a rel="nofollow" href={signInHref(pathname)} className="link self-start text-small font-bold">
            {t("signInToComment")}
          </a>
        )}
        {social.status === "ready" && me && (
          <Composer busy={busy} placeholder={t("addComment")} onSend={(text) => send(text, null)} />
        )}
        {social.status === "ready" && !me && (
          <div className="panel flex flex-col gap-2">
            <p className="text-small font-bold">{t("profileFirst")}</p>
            <CreatorProfileForm profile={null} compact />
          </div>
        )}
      </div>
    </section>
  );
}
