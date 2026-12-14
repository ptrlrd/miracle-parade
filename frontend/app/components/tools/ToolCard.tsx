import { SectionMark, Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { MOBAI_ICON_URL } from "@/lib/site";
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
      className="panel flex h-full items-start gap-3 transition-transform duration-150 hover:-translate-y-0.5"
    >
      {tool.key === "discord" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={MOBAI_ICON_URL}
          alt=""
          width={100}
          height={100}
          loading="lazy"
          decoding="async"
          className="size-8 flex-none object-contain"
        />
      ) : (
        <SectionMark tone="starsea" icon={tool.icon} className="size-8" />
      )}
      <span className="min-w-0">
        <span className="block font-display text-lead font-extrabold text-ink">{title}</span>
        {label && <Tag className="mt-1">{label}</Tag>}
        <span className="mt-1 block text-fine text-muted">{body}</span>
      </span>
    </Link>
  );
}
