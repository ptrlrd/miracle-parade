"use client";

import type { MouseEvent } from "react";
import { Link } from "@/i18n/navigation";
import { Tag } from "@/app/components/ui";
import { PICK_EVENT, type PickDetail } from "@/app/components/tools/VoyageGuide";

export function IsletTile({
  href,
  name,
  label,
  kind,
  zone,
  picture,
}: {
  href: string;
  name: string;
  label: string;
  kind: string;
  zone: string;
  picture?: string;
}) {
  function pick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!document.getElementById("map")) return;
    event.preventDefault();
    window.dispatchEvent(new CustomEvent<PickDetail>(PICK_EVENT, { detail: { zone, islet: name } }));
  }
  return (
    <Link
      href={href}
      onClick={pick}
      className="flex h-full min-w-0 flex-col overflow-hidden gap-1.5 rounded-ctl border border-line bg-panel p-1.5 text-ink no-underline hover:border-ink hover:bg-peach focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={picture}
          alt=""
          width={640}
          height={360}
          loading="lazy"
          decoding="async"
          className="aspect-video w-full rounded-tag bg-ground-deep object-cover"
        />
      ) : (
        <span aria-hidden className="block aspect-video w-full rounded-tag bg-ground-deep" />
      )}
      <span
        className="line-clamp-2 break-words hyphens-auto text-fine leading-[1.3] font-extrabold"
      >
        {label}
      </span>
      <Tag wrap className="min-w-0 max-w-full self-start text-micro [overflow-wrap:anywhere] hyphens-auto">
        {kind}
      </Tag>
    </Link>
  );
}
