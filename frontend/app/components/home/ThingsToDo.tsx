import { getLocale, getTranslations } from "next-intl/server";
import { ToolIcon } from "@/app/components/tools/ToolIcon";
import type { Locale } from "@/i18n/locales";
import { hasOwnMessage } from "@/i18n/messages";
import { Link } from "@/i18n/navigation";
import { HOME_TOOLS } from "@/lib/tool-links";

export async function ThingsToDo() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const worded = await hasOwnMessage(locale, "home.todo.title");
  return (
    <section aria-labelledby="home-todo">
      <h2 id="home-todo" className="text-heading">
        {t(worded ? "home.todo.title" : "nav.tools")}
      </h2>
      <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 lg:mt-6 lg:grid-cols-7 lg:gap-x-5">
        {HOME_TOOLS.map((tool) => (
          <li key={tool.key} className="min-w-0 border-t border-line lg:border-t-2 lg:border-ink">
            <Link
              href={tool.href}
              className="group/todo flex h-full min-h-14 items-center gap-3 py-2 text-ink no-underline lg:flex-col lg:items-start lg:gap-1.5 lg:py-3"
            >
              <ToolIcon art={tool.art} className="size-6 flex-none text-lantern-text lg:size-7" />
              <span className="min-w-0">
                <span className="block font-display text-lead leading-tight font-semibold wrap-anywhere group-hover/todo:underline">
                  {t(`toolsPage.items.${tool.key}.title`)}
                </span>
                <span className="block text-fine text-muted">
                  {t(worded ? `home.todo.lines.${tool.key}` : `toolsPage.items.${tool.key}.body`)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
