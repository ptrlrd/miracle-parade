import type { ReactNode } from "react";
import { LeafHeading, type LeafTone } from "@/app/components/ui";
import { StackedTable } from "@/app/components/data/StackedTable";
import type { LoadedSection } from "@/lib/data-blocks";

export function SectionBlock({
  section,
  lang,
  tone,
  id,
  title,
  lead,
  className,
}: {
  section: LoadedSection;
  lang: string;
  tone: LeafTone;
  id?: string;
  title?: string;
  lead?: ReactNode;
  className?: string;
}) {
  const anchor = id ?? section.id;
  return (
    <section id={anchor} aria-labelledby={`${anchor}-title`} className={className ?? "scroll-mt-24"}>
      <LeafHeading
        id={`${anchor}-title`}
        title={title ?? section.title}
        tone={tone}
        variant="article"
        count={section.rows.length}
      />
      {lead}
      <StackedTable columns={section.columns} rows={section.rows} lang={lang} />
    </section>
  );
}
