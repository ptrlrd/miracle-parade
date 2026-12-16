import type { ReactNode } from "react";
import { ArtMark, type MarkName } from "@/app/components/icons/ArtMark";
import { cn } from "@/lib/cn";

export function EmptyState({
  mark,
  children,
  action,
  role,
  className,
}: {
  mark: MarkName;
  children: ReactNode;
  action?: ReactNode;
  role?: "status";
  className?: string;
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-ctl border-2 border-dashed border-line px-3.5 py-4",
        className,
      )}
    >
      <ArtMark name={mark} className="size-11 flex-none" />
      <p className="min-w-[12rem] flex-1 text-small font-bold">{children}</p>
      {action && <div className="flex flex-none flex-wrap gap-2">{action}</div>}
    </div>
  );
}
