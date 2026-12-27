import type { ReactNode } from "react";
import type { Voice } from "@/i18n/voices";
import { Link } from "@/i18n/navigation";
import type { FurnitureRequest } from "@/lib/furniture-request";
import { localize } from "@/lib/localize";
import { tagHref } from "@/lib/tags";
import type { Entity } from "@/types/game-data";
import { RelRow } from "./sections";
import { Spoken } from "./Spoken";

export function RequestPieces({
  id,
  title,
  request,
  pieces,
  facts,
  line,
  all,
}: {
  id: string;
  title: string;
  request: Pick<FurnitureRequest, "material" | "details">;
  pieces: readonly Entity[];
  facts: Record<string, readonly ReactNode[]>;
  line: Voice;
  all: Voice;
}) {
  const href = tagHref(request.material, "furniture");
  return (
    <div className="mt-5">
      <h3 id={id} className="mb-2 scroll-mt-[calc(var(--jump-height,3rem)+1rem)]">
        {title}
      </h3>
      <p className="mb-3 max-w-measure text-small">
        <Spoken locale={line.locale}>{line.t("bondQuests.requestLine")}</Spoken>
      </p>
      <RelRow entities={pieces} facts={facts} />
      {href && (
        <p className="mt-3">
          <Link href={href} className="link inline-flex min-h-11 items-center font-extrabold">
            <Spoken locale={all.locale}>{all.t("bondQuests.requestAll", { what: localize(request.details, all.locale) })}</Spoken>
          </Link>
        </p>
      )}
    </div>
  );
}
