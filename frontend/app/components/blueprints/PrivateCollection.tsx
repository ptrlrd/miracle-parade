"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { useAccount } from "@/app/components/account/account-store";
import { NotFoundView } from "@/app/components/shell/NotFoundView";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, isBlueprintId, type BlueprintTags, type CollectionPage } from "@/lib/blueprints";
import { editorApi } from "@/lib/editor-api";

export function PrivateCollection({ id, tags }: { id: string; tags: BlueprintTags }) {
  const t = useTranslations("blueprintSocial");
  const tn = useTranslations("notFound");
  const account = useAccount({ eager: true });
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const [found, setFound] = useState<{ userId: string; page: CollectionPage | null } | null>(null);

  useEffect(() => {
    if (!userId || !isBlueprintId(id)) return;
    let live = true;
    editorApi
      .collection(id)
      .then((page) => live && setFound({ userId, page }))
      .catch(() => live && setFound({ userId, page: null }));
    return () => {
      live = false;
    };
  }, [userId, id]);

  const settled =
    account.status === "signedOut" || account.status === "unavailable" || (found && found.userId === userId);
  if (!settled) return <div aria-hidden className="min-h-svh motion-safe:animate-pulse" />;
  const page = found && found.userId === userId ? found.page : null;
  if (!page) {
    return (
      <NotFoundView
        back={
          <Link href={BLUEPRINTS_PATH} className={buttonClasses()}>
            {tn("blueprints")}
          </Link>
        }
      />
    );
  }
  return (
    <>
      <PageBand
        crumb={{ href: BLUEPRINTS_PATH, label: tn("blueprints") }}
        title={<span className="break-words">{page.title}</span>}
        lead={page.public ? t("collectionCount", { count: page.count }) : t("privateCollection")}
      />
      <PageBody>
        {page.blueprints.length > 0 ? (
          <BlueprintGrid blueprints={page.blueprints} tags={tags} />
        ) : (
          <p className="text-small text-muted">{t("emptyCollection")}</p>
        )}
      </PageBody>
    </>
  );
}
