import { cn } from "@/lib/cn";

export interface BannerArtProps {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
}

export function BannerArt({
  src,
  alt,
  priority = false,
  className,
}: BannerArtProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={1600}
      height={900}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={cn(
        "block aspect-video w-full rounded-xl object-cover",
        className,
      )}
    />
  );
}
