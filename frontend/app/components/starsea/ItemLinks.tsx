import { Link } from "@/i18n/navigation";
import type { ShownItem } from "@/lib/data-view";

export function ItemLinks({ items, className }: { items: readonly ShownItem[]; className?: string }) {
  return (
    <ul className={className ?? "flex flex-wrap gap-x-3 gap-y-0 sm:gap-y-1"}>
      {items.map((item, at) => (
        <li key={`${item.name}-${at}`}>
          {item.href ? (
            <Link href={item.href} className="link tap">
              {item.name}
            </Link>
          ) : (
            item.name
          )}
        </li>
      ))}
    </ul>
  );
}
