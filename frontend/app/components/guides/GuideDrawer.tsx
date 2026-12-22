import type { ReactNode } from "react";

export function GuideDrawer({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <div className="mb-3 flex items-baseline gap-2.5 border-b-2 border-ink pb-1.5">
        <h2 id={`${id}-title`} className="min-w-0 text-heading">
          {title}
        </h2>
        <span className="text-small font-bold text-muted tabular-nums">{count}</span>
      </div>
      {children}
    </section>
  );
}
