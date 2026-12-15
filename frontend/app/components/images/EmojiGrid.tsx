import { Download } from "lucide-react";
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
        <li key={tile.file} className="min-w-0">
          <a
            href={tile.full}
            download={tile.download}
            aria-label={`${downloadLabel}: ${tile.label}`}
            className="panel group flex h-full flex-col items-center gap-2 p-3 text-center transition-transform duration-150 hover:-translate-y-0.5"
          >
            <span className="flex size-28 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tile.thumb}
                alt=""
                width={128}
                height={128}
                loading="lazy"
                decoding="async"
                className="max-h-28 max-w-28 object-contain"
              />
            </span>
            <span className="w-full text-small font-bold text-ink break-words">{tile.label}</span>
            <span className="mt-auto inline-flex items-center gap-1.5 link text-fine font-extrabold">
              <Download className="size-4" strokeWidth={2.4} aria-hidden />
              {downloadLabel}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
