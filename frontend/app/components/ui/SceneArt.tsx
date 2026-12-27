import { cn } from "@/lib/cn";
import type { ScenePicture } from "@/types/game-data";

const CARD_WIDTH = 640;
const FULL_WIDTH = 1024;
const FULL_HEIGHT = 512;

export function SceneArt({
  scene,
  alt = "",
  sizes = "(min-width: 80rem) 48rem, (min-width: 64rem) 60vw, 100vw",
  eager = true,
  className,
}: {
  scene: ScenePicture;
  alt?: string;
  sizes?: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={scene.full}
      srcSet={`${scene.card} ${CARD_WIDTH}w, ${scene.full} ${FULL_WIDTH}w`}
      sizes={sizes}
      alt={alt}
      width={FULL_WIDTH}
      height={FULL_HEIGHT}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("block aspect-[2/1] h-auto w-full object-cover", className)}
    />
  );
}
