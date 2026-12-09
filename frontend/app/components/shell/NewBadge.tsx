import { cn } from "@/lib/cn";

export function NewBadge({ label, className }: { label: string; className?: string }) {
  return (
    <>
      <span className="sr-only">, </span>
      <span
        className={cn(
          "inline-flex shrink-0 items-center rounded-full bg-action px-1.5 py-0.5 font-display text-micro leading-none font-extrabold whitespace-nowrap text-action-ink",
          className,
        )}
      >
        {label}
      </span>
    </>
  );
}
