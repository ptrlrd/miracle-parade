"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Heart, LayoutGrid } from "lucide-react";
import { BlueprintPicture } from "@/app/components/blueprints/BlueprintParts";
import { LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, blueprintSearch, EMPTY_QUERY, type Blueprint } from "@/lib/blueprints";
import { editorApi } from "@/lib/editor-api";

export function UsedInBlueprints({ piece, name }: { piece: string; name: string }) {
  const t = useTranslations("blueprints");
  const [found, setFound] = useState<{ piece: string; blueprints: Blueprint[] } | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .blueprintsUsing(piece)
      .then((reply) => {
        if (current) setFound({ piece, blueprints: reply.blueprints });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [piece]);

  if (!found || found.piece !== piece || found.blueprints.length === 0) return null;
  const all = `${BLUEPRINTS_PATH}?${blueprintSearch({ ...EMPTY_QUERY, piece })}`;

  return (
    <section id="blueprints" aria-labelledby="blueprints-title" className="mt-[1.625rem]">
      <LeafHeading
        id="blueprints-title"
        title={t("usedIn")}
        tone="furniture"
        icon={LayoutGrid}
        variant="article"
      />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(10.5rem,100%),1fr))] gap-2.5">
        {found.blueprints.map((blueprint) => {
          const qty = blueprint.pieces.find((each) => each.ref === piece)?.qty ?? 0;
          return (
            <li key={blueprint.id} className="min-w-0">
              <Link
                href={`${BLUEPRINTS_PATH}/${blueprint.id}`}
                className="tile tile-lift flex h-full flex-col gap-2 p-2 text-ink"
              >
                <BlueprintPicture image={blueprint.image} title={blueprint.title} />
                <span className="px-0.5 text-small leading-tight font-extrabold break-words">
                  {blueprint.title}
                </span>
                <span className="mt-auto flex flex-wrap items-center gap-x-2.5 px-0.5 text-fine text-muted tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Heart aria-hidden className="size-3.5" strokeWidth={2.4} />
                    {t("likes", { count: blueprint.likes })}
                  </span>
                  {qty > 0 && <span>{t("needs", { qty })}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-small">
        <Link href={all} className="link font-bold">
          {t("seeAllWith", { name })}
        </Link>
      </p>
    </section>
  );
}
