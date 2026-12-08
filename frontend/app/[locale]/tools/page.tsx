import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Bot,
  CalendarDays,
  Coins,
  Compass,
  CookingPot,
  Fish,
  Flower2,
  Gift,
  Globe,
  Hammer,
  Hourglass,
  House,
  ListChecks,
  PackageSearch,
  Shirt,
  Sparkles,
  Table2,
  UserPlus,
  Ticket,
  TreeDeciduous,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { MOBAI_ICON_URL } from "@/lib/site";
import { PageData } from "@/app/components/server/PageData";

const MAIN = { href: "/dailies", key: "dailies", icon: ListChecks } as const;
const OTHERS = [
  { href: "/tools/catch-now", key: "catch", icon: Fish },
  { href: "/tools/item-finder", key: "finder", icon: PackageSearch },
  { href: "/tools/profit-calculator", key: "profit", icon: Coins },
  { href: "/tools/crafting-calculator", key: "crafting", icon: Hammer },
  { href: "/tools/flower-breeding", key: "flowers", icon: Flower2 },
  { href: "/tools/gifts", key: "gifts", icon: Gift },
  { href: "/tools/events", key: "events", icon: Hourglass },
  { href: "/tools/friend-board", key: "friends", icon: UserPlus },
  { href: "/tools/discord-bot", key: "discord", icon: Bot },
  { href: "/tools/starsea-voyage", key: "voyage", icon: Compass },
  { href: "/tools/starsea-call-tracker", key: "calls", icon: Sparkles },
  { href: "/tools/luca-arbor-planner", key: "arbor", icon: TreeDeciduous },
  { href: "/tools/recipe-finder", key: "recipeFinder", icon: CookingPot },
  { href: "/tools/outfit-studio", key: "studio", icon: Shirt },
  { href: "/tools/house-planner", key: "planner", icon: House },
  { href: "/calendar", key: "calendar", icon: CalendarDays },
  { href: "/data", key: "data", icon: Table2 },
  { href: "/guides/redeem-codes", key: "codes", icon: Ticket },
  { href: "/account", key: "planet", icon: Globe },
] as const satisfies readonly { href: string; key: string; icon: LucideIcon }[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("toolsPage");
  return pageMetadata("/tools", { title: t("title"), description: t("lead") });
}

export default async function ToolsPage() {
  const t = await getTranslations("toolsPage");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools"
        titleKey="toolsPage.title"
        descriptionKey="toolsPage.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <SectionMark tone="action" icon={Wrench} className="size-8 sm:size-9" />
            <h1>{t("title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("lead")}</p>
        </header>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <li className="sm:col-span-2 lg:col-span-3">
            <Link
              href={MAIN.href}
              className="panel flex h-full items-center gap-3.5 transition-transform duration-150 hover:-translate-y-0.5 sm:gap-5 sm:p-5"
            >
              <SectionMark tone="action" icon={MAIN.icon} className="size-12 sm:size-16" />
              <span className="min-w-0 flex-1">
                <span className="block text-fine font-extrabold text-muted">{t("main")}</span>
                <span className="block font-display text-heading font-extrabold text-ink">
                  {t(`items.${MAIN.key}.title`)}
                </span>
                <span className="mt-1 block max-w-[60ch] text-small text-muted sm:text-base">
                  {t(`items.${MAIN.key}.body`)}
                </span>
              </span>
              <span
                aria-hidden
                className="flex size-10 flex-none items-center justify-center rounded-full bg-action text-action-ink"
              >
                <ArrowRight className="size-5" strokeWidth={2.6} />
              </span>
            </Link>
          </li>
          {OTHERS.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="panel flex h-full items-start gap-3 transition-transform duration-150 hover:-translate-y-0.5"
              >
                {item.key === "discord" ? (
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
                  <SectionMark tone="starsea" icon={item.icon} className="size-8" />
                )}
                <span className="min-w-0">
                  <span className="block font-display text-lead font-extrabold text-ink">
                    {t(`items.${item.key}.title`)}
                  </span>
                  <span className="mt-1 block text-fine text-muted">
                    {t(`items.${item.key}.body`)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
