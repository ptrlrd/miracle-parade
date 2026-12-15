import { Tag } from "@/app/components/ui";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { Link } from "@/i18n/navigation";
import type { ToolLink } from "@/lib/tool-links";

export function ToolCard({
  tool,
  title,
  body,
  label,
}: {
  tool: ToolLink;
  title: string;
  body: string;
  label?: string;
}) {
  return (
    <Link
      href={tool.href}
      className="group/tool panel flex h-full items-start gap-3 transition-transform duration-150 hover:-translate-y-0.5"
    >
      <ArtMark
        name={tool.art}
        className="size-12 motion-safe:transition-transform motion-safe:duration-150 group-hover/tool:-rotate-3"
      />
      <span className="min-w-0">
        <span className="block font-display text-lead font-extrabold text-ink">{title}</span>
        {label && <Tag className="mt-1">{label}</Tag>}
        <span className="mt-1 block text-fine text-muted">{body}</span>
      </span>
    </Link>
  );
}
