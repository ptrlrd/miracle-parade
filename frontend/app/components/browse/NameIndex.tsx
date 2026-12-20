import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { BrowseCard } from "./types";

export async function NameIndex({ items }: { items: readonly Pick<BrowseCard, "href" | "name">[] }) {
  if (items.length === 0) return null;
  const t = await getTranslations("browse");
  return (
    <details className="container-page mt-4 pb-6">
      <summary className="cursor-pointer font-extrabold">{t("nameIndex", { count: items.length })}</summary>
      <ul className="mt-3 columns-2 gap-x-6 text-small sm:columns-3 lg:columns-4">
        {items.map((item) => (
          <li key={item.href} className="break-inside-avoid py-0.5">
            <Link href={item.href} className="link">
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
