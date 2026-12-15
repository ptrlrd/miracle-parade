import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function EnglishNote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-fine text-muted italic", className)}>{children}</p>;
}

export function InEnglish({
  shown,
  note,
  children,
  className,
}: {
  shown: boolean;
  note: string;
  children: ReactNode;
  className?: string;
}) {
  if (!shown) return children;
  return (
    <div className={className}>
      <div lang="en">{children}</div>
      <EnglishNote className="-mt-1 mb-3">{note}</EnglishNote>
    </div>
  );
}
