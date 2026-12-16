"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bookmark, Check, FolderPlus, UserCheck, UserPlus } from "lucide-react";
import { Notice } from "@/app/components/contribute/shared";
import { Button, TextInput, buttonClasses, inputClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  BIO_MAX,
  COLLECTION_TITLE_MAX,
  NAME_MAX,
  SAVED_PATH,
  creatorHref,
  isHandle,
  type CreatorCard,
  type CreatorProfile,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { ApiError, editorApi, signInHref } from "@/lib/editor-api";
import {
  changeCollections,
  loadCollections,
  setFollowing,
  setProfile,
  useCollections,
  useSocial,
} from "./social-store";

export function useApiError(): (error: unknown) => string {
  const fb = useTranslations("friendBoard");
  return (error) => {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  };
}

export function ByLine({ by, className }: { by: CreatorCard | null; className?: string }) {
  const t = useTranslations("blueprintSocial");
  if (!by) return null;
  return (
    <span className={cn("min-w-0 truncate", className)}>
      {t.rich("by", {
        name: () => (
          <Link href={creatorHref(by.handle)} className="link font-bold">
            {by.name}
          </Link>
        ),
      })}
    </span>
  );
}

function SignInFirst({ label, className }: { label: string; className?: string }) {
  const pathname = usePathname();
  return (
    <a rel="nofollow" href={signInHref(pathname)} className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11", className)}>
      {label}
    </a>
  );
}

export function FollowButton({
  handle,
  onFollowers,
  className,
}: {
  handle: string;
  onFollowers?: (followers: number) => void;
  className?: string;
}) {
  const t = useTranslations("blueprintSocial");
  const social = useSocial({ eager: true });
  const errorText = useApiError();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (social.status === "signedOut") return <SignInFirst label={t("signInToFollow")} className={className} />;
  if (social.status !== "ready") return null;
  if (social.me.profile?.handle === handle) return null;
  const following = social.me.following.includes(handle);

  async function toggle() {
    setBusy(true);
    setError(null);
    setFollowing(handle, !following);
    try {
      const saved = await editorApi.followCreator(handle, !following);
      onFollowers?.(saved.followers);
    } catch (failure) {
      setFollowing(handle, following);
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={cn("inline-flex flex-col gap-1.5", className)}>
      <Button
        variant={following ? "secondary" : "primary"}
        size="sm"
        className="min-h-11"
        aria-pressed={following}
        disabled={busy}
        onClick={toggle}
      >
        {following ? (
          <UserCheck aria-hidden className="size-4" strokeWidth={2.6} />
        ) : (
          <UserPlus aria-hidden className="size-4" strokeWidth={2.6} />
        )}
        {following ? t("following") : t("follow")}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </span>
  );
}

export function SaveButton({ blueprintId, className }: { blueprintId: string; className?: string }) {
  const t = useTranslations("blueprintSocial");
  const uid = useId();
  const social = useSocial({ eager: true });
  const userId = social.status === "ready" ? social.userId : null;
  const list = useCollections(userId);
  const errorText = useApiError();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (userId) loadCollections(userId).catch(() => setError(null));
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    function away(event: PointerEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (social.status === "signedOut") return <SignInFirst label={t("signInToSave")} className={className} />;
  if (!userId || !list) return null;
  const saved = list.find((each) => each.saved);
  const isSaved = Boolean(saved?.holds.includes(blueprintId));

  async function keep(collectionId: string | null, next: boolean) {
    setBusy(true);
    setError(null);
    const target = collectionId ?? saved?.id ?? null;
    const mark = (on: boolean) =>
      changeCollections((all) =>
        all.map((each) =>
          each.id === target || (!collectionId && each.saved)
            ? {
                ...each,
                count: each.count + (on === each.holds.includes(blueprintId) ? 0 : on ? 1 : -1),
                holds: on ? [...new Set([...each.holds, blueprintId])] : each.holds.filter((id) => id !== blueprintId),
              }
            : each,
        ),
      );
    mark(next);
    try {
      await editorApi.collectBlueprint(blueprintId, collectionId, next);
    } catch (failure) {
      mark(!next);
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      const made = (await editorApi.createCollection({ title: name, note: "", public: true })).collection;
      changeCollections((all) => [...all, { ...made, holds: [] }]);
      setTitle("");
      await keep(made.id, true);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  const others = list.filter((each) => !each.saved);
  return (
    <div ref={box} className={cn("relative inline-flex flex-wrap items-center gap-2", className)}>
      <Button
        variant={isSaved ? "primary" : "secondary"}
        size="sm"
        className="min-h-11"
        aria-pressed={isSaved}
        disabled={busy}
        onClick={() => keep(null, !isSaved)}
      >
        <Bookmark aria-hidden className={cn("size-4", isSaved && "fill-current")} strokeWidth={2.6} />
        {isSaved ? t("saved") : t("save")}
      </Button>
      <Button
        variant="quiet"
        size="sm"
        className="min-h-11"
        aria-expanded={open}
        aria-controls={`${uid}-menu`}
        onClick={() => setOpen(!open)}
      >
        <FolderPlus aria-hidden className="size-4" strokeWidth={2.6} />
        {t("addToCollection")}
      </Button>
      {open && (
        <div
          id={`${uid}-menu`}
          className="absolute top-full left-0 z-20 mt-1.5 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-ctl border-2 border-line bg-paper p-2.5 shadow-bar"
        >
          {others.length === 0 && <p className="text-fine text-muted">{t("noCollections")}</p>}
          {others.length > 0 && (
            <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
              {others.map((each) => {
                const held = each.holds.includes(blueprintId);
                return (
                  <li key={each.id}>
                    <button
                      type="button"
                      aria-pressed={held}
                      disabled={busy}
                      onClick={() => keep(each.id, !held)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-ctl px-2 text-start text-small font-bold hover:bg-panel"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-5 flex-none place-items-center rounded-md border-2 border-line",
                          held && "border-action bg-action text-action-ink",
                        )}
                      >
                        {held && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{each.title}</span>
                      <span className="text-fine text-muted tabular-nums">{each.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form onSubmit={create} className="flex gap-1.5 border-t-2 border-dotted border-line pt-2">
            <TextInput
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={COLLECTION_TITLE_MAX}
              placeholder={t("newCollection")}
              aria-label={t("newCollection")}
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="sm" className="min-h-11" disabled={busy || !title.trim()}>
              {t("create")}
            </Button>
          </form>
          <Link href={SAVED_PATH} className="link text-fine font-bold">
            {t("manageCollections")}
          </Link>
        </div>
      )}
      {error && <Notice tone="error" className="w-full">{error}</Notice>}
    </div>
  );
}

export function CreatorProfileForm({
  profile,
  onSaved,
  compact = false,
}: {
  profile: CreatorProfile | null;
  onSaved?: (profile: CreatorProfile) => void;
  compact?: boolean;
}) {
  const t = useTranslations("blueprintSocial");
  const errorText = useApiError();
  const [handle, setHandle] = useState(profile?.handle ?? "");
  const [name, setName] = useState(profile?.name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const label = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hint = "text-fine font-normal text-muted";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleanHandle = handle.trim().toLowerCase();
    if (!isHandle(cleanHandle)) {
      setNotice({ tone: "error", text: t("handleRule") });
      return;
    }
    if (!name.trim()) {
      setNotice({ tone: "error", text: t("nameNeeded") });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const saved = (await editorApi.saveCreatorProfile({ handle: cleanHandle, name, bio })).profile;
      setProfile(saved);
      setHandle(saved.handle);
      setNotice({ tone: "done", text: t("profileSaved") });
      onSaved?.(saved);
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          {t("name")}
          <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_MAX * 2} autoComplete="nickname" />
        </label>
        <label className={label}>
          {t("handle")}
          <span className={hint}>{t("handleHint")}</span>
          <TextInput
            value={handle}
            onChange={(event) => setHandle(event.target.value.toLowerCase())}
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      </div>
      {!compact && (
        <label className={label}>
          {t("bio")}
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={BIO_MAX * 2}
            rows={2}
            className={cn(inputClasses(), "min-h-20 py-2")}
          />
        </label>
      )}
      <p className={hint}>{t("profilePublic")}</p>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <Button type="submit" className="min-h-11 self-start" disabled={busy}>
        {profile ? t("saveProfile") : t("createProfile")}
      </Button>
    </form>
  );
}
