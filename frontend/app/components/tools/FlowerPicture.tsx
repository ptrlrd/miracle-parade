import { cn } from "@/lib/cn";

export interface FlowerPictureProps {
  icon?: string;
  className?: string;
}

export function FlowerPicture({ icon, className }: FlowerPictureProps) {
  if (!icon) {
    return (
      <span
        aria-hidden
        className={cn("flex-none rounded-full border border-line", className)}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={icon}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn("flex-none object-contain", className)}
    />
  );
}
