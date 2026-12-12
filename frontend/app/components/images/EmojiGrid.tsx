import { Download } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import type { EmojiTile } from "@/lib/image-gallery";

export function EmojiGrid({
  tiles,
  downloadLabel,
}: {
  tiles: readonly EmojiTile[];
  downloadLabel: string;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
      {tiles.map((tile) => (
        <li
          key={tile.file}
          className="panel flex min-w-0 flex-col items-center gap-2 p-3 text-center"
        >
          <a
            href={tile.full}
            target="_blank"
            rel="noopener"
            className="flex size-28 items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={tile.thumb}
              alt={tile.label}
              width={128}
              height={128}
              loading="lazy"
              decoding="async"
              className="max-h-28 max-w-28 object-contain"
            />
          </a>
          <span className="w-full text-small font-bold break-words">
            {tile.label}
          </span>
          <a
            href={tile.full}
            download={tile.download}
            target="_blank"
            rel="noopener"
            aria-label={`${downloadLabel}: ${tile.label}`}
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <Download className="size-4" strokeWidth={2.4} aria-hidden />
            {downloadLabel}
          </a>
        </li>
      ))}
    </ul>
  );
}
