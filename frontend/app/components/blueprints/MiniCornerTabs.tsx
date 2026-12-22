import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, OUTFITS_PATH, type PostKind } from "@/lib/blueprints";
import { QUESTIONS_PATH } from "@/lib/questions";
import { cn } from "@/lib/cn";

type Tab = PostKind | "question";

export async function MiniCornerTabs({ current }: { current: Tab }) {
  const t = await getTranslations("outfitPosts");
  const tabs: { kind: Tab; href: string; label: string }[] = [
    { kind: "blueprint", href: BLUEPRINTS_PATH, label: t("tabBlueprints") },
    { kind: "outfit", href: OUTFITS_PATH, label: t("tabOutfits") },
    { kind: "question", href: QUESTIONS_PATH, label: t("tabQuestions") },
  ];
  return (
    <nav aria-label={t("tabsLabel")} className="flex flex-wrap gap-1.5">
      {tabs.map((tab) => (
        <Link
          key={tab.kind}
          href={tab.href}
          aria-current={tab.kind === current ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-ctl border-2 px-4 font-display text-base font-extrabold",
            tab.kind === current
              ? "border-pick bg-pick text-pick-ink"
              : "border-line bg-paper text-ink hover:bg-panel",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
