"use client";

import { use } from "react";
import { useTranslations } from "next-intl";
import { FoundToggle } from "@/app/components/found";
import { IconTile, UnknownSlip } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { mainLinkProps, TileFacts } from "./BrowseResults";
import { BrowseValueView } from "./BrowseValueView";
import type { PreviewHandlers } from "./HoverPreview";
import { LinkPreviewContext } from "./preview-context";
import type { BrowseConfig, BrowseItem, BrowseLink } from "./types";

function Resident({ link }: { link: BrowseLink }) {
  const previewHandlers = use(LinkPreviewContext);
  return (
    <li>
      <Link
        href={link.href}
        title={link.label}
        aria-label={link.label}
        {...previewHandlers?.(link)}
        className="block rounded-[0.75rem] transition-transform duration-150 hover:-translate-y-0.5"
      >
        <IconTile entity={link.art} size="sm" className="size-10" />
      </Link>
    </li>
  );
}

export function StarseaLine({
  items,
  config,
  handlersFor,
}: {
  items: BrowseItem[];
  config: BrowseConfig;
  handlersFor: (item: BrowseItem) => PreviewHandlers;
}) {
  const bs = useTranslations("browse");
  const stops = config.stops ?? [];
  return (
    <ol className="grid gap-3 lg:grid-cols-2">
      {items.map((item) => {
        const groups = stops
          .map((key) => ({ key, value: item.fields[key] }))
          .filter(
            (group): group is { key: string; value: { type: "links"; links: BrowseLink[] } } =>
              group.value?.type === "links",
          );
        const unlock = item.fields.unlock;
        return (
          <li key={item.id} className="panel flex min-w-0 items-start gap-3 sm:gap-4">
            <div data-preview-anchor className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1 sm:w-24">
              <IconTile entity={item.art} size="fill" round className="border-4" />
              <FoundToggle id={item.id} kind={item.kind} name={item.name} />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div>
                <h2 className="text-headline leading-tight">
                  <Link href={item.href} {...mainLinkProps(handlersFor(item))} className="link">
                    {item.name}
                  </Link>
                </h2>
                <div className="mt-0.5 text-fine text-muted">
                  <TileFacts item={item} config={config} />
                </div>
              </div>

              {groups.length === 0 && (
                <UnknownSlip className="self-start">{bs("stationEmpty")}</UnknownSlip>
              )}
              {groups.map(({ key, value }) => (
                <div key={key}>
                  <p className="flex items-baseline gap-1.5 text-fine font-extrabold">
                    {config.labels[key]}
                    <span className="font-bold text-muted tabular-nums">{value.links.length}</span>
                  </p>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {value.links.map((link) => (
                      <Resident key={link.href} link={link} />
                    ))}
                  </ul>
                </div>
              ))}
              {unlock && unlock.type !== "none" && (
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-fine">
                  <span className="font-extrabold">{config.labels.unlock}:</span>
                  <BrowseValueView value={unlock} variant="stack" />
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
