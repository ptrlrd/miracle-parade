"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Flag, Heart, Pencil, Shuffle } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { SaveButton } from "./SocialParts";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { SHARE_PATH, listPathFor, sharePathFor, type PostKind } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";

interface Standing {
  userId: string;
  mine: boolean;
  liked: boolean;
}

export function BlueprintActions({
  id,
  likes: startLikes,
  kind = "blueprint",
}: {
  id: string;
  likes: number;
  kind?: PostKind;
}) {
  const t = useTranslations("blueprints");
  const ts = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const router = useRouter();
  const pathname = usePathname();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";
  const [standing, setStanding] = useState<Standing | null>(null);
  const [likes, setLikes] = useState(startLikes);
  const [liked, setLiked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const [reported, setReported] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myBlueprints()
      .then((mine) => {
        if (!current) return;
        setStanding({
          userId,
          mine: mine.blueprints.some((own) => own.id === id),
          liked: mine.liked.includes(id),
        });
      })
      .catch(() => {
        if (current) setStanding({ userId, mine: false, liked: false });
      });
    return () => {
      current = false;
    };
  }, [userId, id]);

  const known = standing && standing.userId === userId ? standing : null;
  const isLiked = liked ?? known?.liked ?? false;

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 404) return t("gone");
    if (error.status === 422) return error.message || fb("errors.failed");
    return fb("errors.failed");
  }

  async function toggleLike() {
    const next = !isLiked;
    setBusy(true);
    setLiked(next);
    setLikes(likes + (next ? 1 : -1));
    try {
      const saved = await editorApi.likeBlueprint(id, next);
      setLikes(saved.likes);
      setLiked(saved.liked);
    } catch (error) {
      setLiked(!next);
      setLikes(likes);
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function report() {
    setBusy(true);
    try {
      await editorApi.reportBlueprint(id);
      setReported(true);
      setNotice({ tone: "done", text: t("reported") });
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(asAdmin: boolean) {
    setBusy(true);
    try {
      if (asAdmin) await editorApi.removeBlueprint(id);
      else await editorApi.deleteBlueprint(id);
      router.push(listPathFor(kind));
      router.refresh();
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5 border-t-2 border-dotted border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        {me ? (
          <Button
            variant={isLiked ? "primary" : "secondary"}
            className="min-h-11"
            aria-pressed={isLiked}
            disabled={busy || (userId !== null && !known)}
            onClick={toggleLike}
          >
            <Heart aria-hidden className={cn("size-4", isLiked && "fill-current")} strokeWidth={2.6} />
            {isLiked ? t("liked") : t("like")}
          </Button>
        ) : (
          account.status === "signedOut" && (
            <a rel="nofollow" href={signInHref(pathname)} className={cn(buttonClasses({ variant: "secondary" }), "min-h-11")}>
              <Heart aria-hidden className="size-4" strokeWidth={2.6} />
              {t("signInToLike")}
            </a>
          )
        )}
        <span role="status" className="text-small font-bold tabular-nums">
          {t("likes", { count: Math.max(0, likes) })}
        </span>
      </div>
      <SaveButton blueprintId={id} />
      {me && kind === "blueprint" && (
        <Link
          href={`${SHARE_PATH}?remix=${id}`}
          className={cn(buttonClasses({ variant: "quiet", size: "sm" }), "min-h-11 self-start")}
        >
          <Shuffle aria-hidden className="size-4" strokeWidth={2.6} />
          {ts("remixThis")}
        </Link>
      )}
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {known && (
        <div className="flex flex-wrap items-center gap-2">
          {known.mine && (
            <>
              <Link
                href={`${sharePathFor(kind)}?edit=${id}`}
                className={cn(buttonClasses({ variant: "quiet", size: "sm" }), "min-h-11")}
              >
                <Pencil aria-hidden className="size-4" strokeWidth={2.6} />
                {t("edit")}
              </Link>
              <ConfirmButton
                label={t("delete")}
                confirmLabel={fb("deleteYes")}
                cancelLabel={fb("keep")}
                disabled={busy}
                onConfirm={() => remove(false)}
              />
            </>
          )}
          {!known.mine && !reported && (
            <ReportButton disabled={busy} onConfirm={report} />
          )}
          {admin && !known.mine && (
            <ConfirmButton
              danger
              label={fb("remove")}
              confirmLabel={fb("removeYes")}
              cancelLabel={fb("keep")}
              disabled={busy}
              onConfirm={() => remove(true)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ReportButton({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const t = useTranslations("blueprints");
  const fb = useTranslations("friendBoard");
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        variant="quiet"
        size="sm"
        className="min-h-11 text-danger!"
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        <Flag aria-hidden className="size-4" strokeWidth={2.6} />
        {t("report")}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-ctl bg-paper p-2.5">
      <p className="text-small font-bold">{t("reportAsk")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="min-h-11"
          disabled={disabled}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {t("reportYes")}
        </Button>
        <Button variant="quiet" size="sm" className="min-h-11" onClick={() => setAsking(false)}>
          {fb("keep")}
        </Button>
      </div>
    </div>
  );
}
