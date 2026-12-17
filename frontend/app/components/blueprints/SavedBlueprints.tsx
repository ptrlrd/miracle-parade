"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Globe, Lock, Trash2 } from "lucide-react";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { Notice } from "@/app/components/contribute/shared";
import { Button, LeafHeading, TextInput, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  COLLECTION_TITLE_MAX,
  collectionHref,
  creatorHref,
  type BlueprintTags,
  type CollectionPage,
  type MyCollection,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { editorApi, signInHref } from "@/lib/editor-api";
import { ProfileEditor } from "@/app/components/profile/ProfileEditor";
import { useApiError } from "./SocialParts";
import { changeCollections, loadCollections, useCollections, useSocial } from "./social-store";

export function SavedBlueprints({ tags }: { tags: BlueprintTags }) {
  const t = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const tp = useTranslations("profile");
  const uid = useId();
  const pathname = usePathname();
  const social = useSocial({ eager: true });
  const userId = social.status === "ready" ? social.userId : null;
  const list = useCollections(userId);
  const errorText = useApiError();
  const [chosen, setChosen] = useState<string | null>(null);
  const [opened, setOpened] = useState<CollectionPage | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (userId) loadCollections(userId).catch(() => setNotice({ tone: "error", text: fb("errors.failed") }));
  }, [userId, fb]);

  const active = list ? (list.find((each) => each.id === chosen) ?? list[0] ?? null) : null;
  const activeId = active?.id ?? null;
  const activeCount = active?.count ?? 0;

  useEffect(() => {
    if (!activeId) return;
    let live = true;
    editorApi
      .collection(activeId)
      .then((page) => live && setOpened(page))
      .catch(() => live && setOpened(null));
    return () => {
      live = false;
    };
  }, [activeId, activeCount]);

  if (social.status === "signedOut") {
    return (
      <div className="flex flex-col items-start gap-2.5">
        <p className="max-w-measure text-small">{t("savedSignIn")}</p>
        <a rel="nofollow" href={signInHref(pathname)} className={buttonClasses()}>
          {fb("signIn")}
        </a>
      </div>
    );
  }
  if (social.status === "unavailable") return <p className="text-small">{t("unreachable")}</p>;
  if (social.status !== "ready" || !list) {
    return (
      <p role="status" className="text-small text-muted">
        {fb("checking")}
      </p>
    );
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const made = (await editorApi.createCollection({ title, note: "", public: true })).collection;
      changeCollections((all) => [...all, { ...made, holds: [] }]);
      setChosen(made.id);
      setTitle("");
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function update(collection: MyCollection, change: Partial<Pick<MyCollection, "title" | "note" | "public">>) {
    setBusy(true);
    setNotice(null);
    try {
      const saved = (
        await editorApi.updateCollection(collection.id, {
          title: change.title ?? collection.title,
          note: change.note ?? collection.note,
          public: change.public ?? collection.public,
        })
      ).collection;
      changeCollections((all) => all.map((each) => (each.id === saved.id ? { ...each, ...saved } : each)));
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(collection: MyCollection) {
    setBusy(true);
    setNotice(null);
    try {
      await editorApi.deleteCollection(collection.id);
      changeCollections((all) => all.filter((each) => each.id !== collection.id));
      setChosen(null);
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  const profile = social.me.profile;
  const shown = opened && opened.id === activeId ? opened : null;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${uid}-profile`} className="panel flex flex-col gap-3">
        <LeafHeading id={`${uid}-profile`} title={tp("editorTitle")} tone="furniture" className="mb-0" />
        <p className="max-w-measure text-small">{tp("editorLead")}</p>
        {profile && (
          <Link href={creatorHref(profile.handle)} className="link self-start text-small font-bold">
            {t("viewProfile")}
          </Link>
        )}
        <ProfileEditor profile={profile} />
      </section>

      <section aria-labelledby={`${uid}-lists`} className="flex flex-col gap-3">
        <LeafHeading id={`${uid}-lists`} title={t("collections")} tone="furniture" className="mb-0" />
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("collections")}>
          {list.map((each) => (
            <button
              key={each.id}
              type="button"
              role="tab"
              aria-selected={each.id === activeId}
              onClick={() => setChosen(each.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3.5 text-small font-bold",
                each.id === activeId ? "border-action bg-action text-action-ink" : "border-line bg-paper text-ink hover:bg-panel",
              )}
            >
              {each.saved || !each.public ? (
                <Lock aria-hidden className="size-3.5" strokeWidth={2.6} />
              ) : (
                <Globe aria-hidden className="size-3.5" strokeWidth={2.6} />
              )}
              {each.saved ? t("savedList") : each.title}
              <span className="tabular-nums opacity-80">{each.count}</span>
            </button>
          ))}
        </div>
        <form onSubmit={create} className="flex max-w-md gap-1.5">
          <TextInput
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={COLLECTION_TITLE_MAX}
            placeholder={t("newCollection")}
            aria-label={t("newCollection")}
            className="min-w-0 flex-1"
          />
          <Button type="submit" className="min-h-11" disabled={busy || !title.trim()}>
            {t("create")}
          </Button>
        </form>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        {active && (
          <div className="flex flex-col gap-3">
            {!active.saved && (
              <div className="flex flex-wrap items-center gap-2 rounded-ctl bg-panel p-2.5">
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-11"
                  disabled={busy}
                  aria-pressed={active.public}
                  onClick={() => update(active, { public: !active.public })}
                >
                  {active.public ? (
                    <Globe aria-hidden className="size-4" strokeWidth={2.6} />
                  ) : (
                    <Lock aria-hidden className="size-4" strokeWidth={2.6} />
                  )}
                  {active.public ? t("publicCollection") : t("privateCollection")}
                </Button>
                {active.public && (
                  <Link href={collectionHref(active.id)} className="link text-small font-bold">
                    {t("openShareable")}
                  </Link>
                )}
                <Button variant="quiet" size="sm" className="ms-auto min-h-11 text-danger!" disabled={busy} onClick={() => remove(active)}>
                  <Trash2 aria-hidden className="size-4" strokeWidth={2.6} />
                  {t("deleteCollection")}
                </Button>
              </div>
            )}
            {active.saved && <p className="text-fine text-muted">{t("savedPrivate")}</p>}
            {shown && shown.blueprints.length > 0 && <BlueprintGrid blueprints={shown.blueprints} tags={tags} />}
            {shown && shown.blueprints.length === 0 && <p className="text-small text-muted">{t("emptyCollection")}</p>}
            {!shown && (
              <p role="status" className="text-small text-muted">
                {t("loading")}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
