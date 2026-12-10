import { cn } from "@/lib/cn";

export function NewBadge({
  label,
  className,
  decorative = false,
}: {
  label: string;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <>
      {!decorative && <span className="sr-only">, </span>}
      <span
        aria-hidden={decorative || undefined}
        className={cn(
          "inline-flex shrink-0 items-center rounded-full bg-[var(--horn,var(--action))] px-1.5 py-0.5 font-display text-micro leading-none font-extrabold whitespace-nowrap text-[var(--horn-ink,var(--action-ink))]",
          className,
        )}
      >
        {label}
      </span>
    </>
  );
}
