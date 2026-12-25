import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export function TickBox({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        "flex size-7 flex-none items-center justify-center rounded-ctl border-2",
        done ? "border-action-press bg-action text-action-ink" : "border-line-strong bg-paper",
      )}
    >
      {done && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
    </span>
  );
}
