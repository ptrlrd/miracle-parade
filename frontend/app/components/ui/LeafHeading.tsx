import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { TONE_CLASS, type LeafTone } from "./section";

export function SectionMark({ tone, className }: { tone: LeafTone; className?: string }) {
  return <span aria-hidden className={cn("leaf-mark", TONE_CLASS[tone], className)} />;
}

export interface LeafHeadingProps {
  title: ReactNode;
  tone?: LeafTone;
  variant?: "panel" | "article";
  count?: number;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  className?: string;
}

export function LeafHeading({
  title,
  tone = "gallery",
  variant = "panel",
  count,
  action,
  as: Heading = "h2",
  id,
  className,
}: LeafHeadingProps) {
  const article = variant === "article";
  return (
    <div
      className={cn(
        "flex items-center gap-2.5",
        article ? "mb-3 border-b-4 border-dotted border-line pb-1.5" : "mb-3",
        className,
      )}
    >
      <SectionMark tone={tone} className={article ? "size-6" : "size-[1.375rem]"} />
      <Heading
        id={id}
        className={cn("min-w-0 text-ink", article ? "text-heading" : "text-headline")}
      >
        {title}
      </Heading>
      {count !== undefined && (
        <span className="self-end pb-0.5 text-sm font-bold text-muted tabular-nums">{count}</span>
      )}
      {action && <div className="ml-auto shrink-0 pl-2 text-right text-sm">{action}</div>}
    </div>
  );
}
