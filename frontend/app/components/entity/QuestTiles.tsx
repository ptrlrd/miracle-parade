import type { ReactNode } from "react";
import { Sprout, Table2 } from "lucide-react";
import { Link } from "@/i18n/navigation";

export function QuestChoiceTile({
  href,
  title,
  note,
  kind,
}: {
  href: string;
  title: string;
  note: string;
  kind: "potted" | "table";
}) {
  const Glyph = kind === "potted" ? Sprout : Table2;
  return (
    <Link
      href={href}
      className="tile tile-lift flex h-full flex-col items-center rounded-[1.125rem]! px-1.5 py-2.5 text-center text-fine leading-tight font-extrabold text-ink"
    >
      <span className="mb-1.5 grid size-14 flex-none place-items-center rounded-tile border-[3px] border-line bg-tile-green text-section-text">
        <Glyph aria-hidden className="size-7" strokeWidth={2} />
      </span>
      <span className="line-clamp-3 max-w-full min-w-0 text-balance [overflow-wrap:anywhere]">{title}</span>
      <span className="mt-1 line-clamp-3 max-w-full text-micro font-semibold text-muted">{note}</span>
    </Link>
  );
}

export function QuestTileRow({ children }: { children: ReactNode[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:max-w-xl">
      {children.map((child, at) => (
        <li key={at} className="min-w-0">
          {child}
        </li>
      ))}
    </ul>
  );
}
