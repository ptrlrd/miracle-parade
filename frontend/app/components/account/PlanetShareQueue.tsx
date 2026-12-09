"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { Button } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { editorApi, type QueuedPlanetShare } from "@/lib/editor-api";
import { fileSizeLabel, planetFileUrl, planetHref } from "@/lib/planet-share";

export function PlanetShareQueue() {
  const t = useTranslations("account.planetQueue");
  const [stamp, setStamp] = useState(0);
  const [loaded, setLoaded] = useState<{ stamp: number; shares: QueuedPlanetShare[] | null } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    editorApi
      .planetShareQueue()
      .then((queue) => {
        if (current) setLoaded({ stamp, shares: queue.shares });
      })
      .catch(() => {
        if (current) setLoaded({ stamp, shares: null });
      });
    return () => {
      current = false;
    };
  }, [stamp]);

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setStamp((value) => value + 1);
  }

  const shares = loaded?.shares ?? null;

  return (
    <section className="flex max-w-[44rem] flex-col gap-2">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
      </div>
      {!loaded && <p role="status">{t("loading")}</p>}
      {loaded && !shares && <p role="alert">{t("failed")}</p>}
      {failed && <p role="alert">{t("actionFailed")}</p>}
      {shares && shares.length === 0 && (
        <p className="rounded-ctl bg-panel px-3 py-4 text-small text-muted">{t("empty")}</p>
      )}
      {shares && shares.length > 0 && (
        <ul className="flex flex-col gap-2">
          {shares.map((share) => (
            <li key={share.id} className="flex min-w-0 flex-col gap-2 rounded-ctl border-2 border-line bg-paper p-2.5 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={planetFileUrl(share.id, "thumb")}
                alt=""
                width={share.width}
                height={share.height}
                loading="lazy"
                className="aspect-[4/3] w-full flex-none rounded-ctl bg-panel object-cover sm:w-44"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link href={planetHref(share.id)} className="link text-small font-extrabold break-words">
                  {share.title}
                </Link>
                <p className="text-fine text-muted">
                  {t("details", {
                    uploader: share.uploader ?? "?",
                    server: share.server,
                    size: fileSizeLabel(share.bytes),
                    format: share.format.toUpperCase(),
                    width: share.width,
                    height: share.height,
                  })}
                  {share.anonymous ? ` · ${t("anonymous")}` : ""}
                </p>
                {share.note && <p className="text-small break-words">{share.note}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    className="min-h-11"
                    onClick={() => act(() => editorApi.approvePlanetShare(share.id))}
                  >
                    {t("approve")}
                  </Button>
                  <ConfirmButton
                    danger
                    label={t("remove")}
                    confirmLabel={t("removeYes")}
                    cancelLabel={t("keep")}
                    onConfirm={() => act(() => editorApi.removePlanetShare(share.id))}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
