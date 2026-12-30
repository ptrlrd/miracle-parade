import { useTranslations } from "next-intl";
import { Tag } from "@/app/components/ui/Badge";
import type { TitleGroup, TitleGroupId } from "@/lib/player-titles";

export function TitleGroups({ groups }: { groups: TitleGroup[] }) {
  const t = useTranslations();
  const heading: Record<TitleGroupId, string> = {
    omnidex: t("nav.gallery"),
    neighbors: t("nav.neighbors"),
    vignettes: t("nav.vignettes"),
    minicorner: t("blueprints.title"),
    events: t("guides.category.events"),
    skills: t("achievements.titleGroups.skills"),
    loomix: t("achievements.titleGroups.loomix"),
    more: t("achievements.titleGroups.more"),
  };
  return (
    <div className="gap-x-10 md:columns-2 xl:columns-3">
      {groups.map((group) => (
        <section key={group.id} className="mb-5 break-inside-avoid">
          <h3 className="flex items-baseline gap-2">
            {heading[group.id]}
            <span className="font-sans text-fine font-bold text-muted tabular-nums">{group.count}</span>
          </h3>
          {group.lines.map((line) => (
            <div key={line.key} className="mt-1 not-first-of-type:mt-3">
              {(line.unlock || group.id === "vignettes") && (
                <p className="mb-1 text-small leading-5 text-muted">{line.unlock || t("vignettes.skillTitle")}</p>
              )}
              <ul className="flex flex-wrap gap-1.5 max-sm:gap-1">
                {line.titles.map((title, at) => (
                  <li key={at} className="flex max-w-full">
                    <Tag wrap>
                      {title.level !== undefined && (
                        <span className="flex-none font-normal text-muted tabular-nums">
                          {t("lucaArbor.levelShort", { level: title.level })}
                        </span>
                      )}
                      {title.name}
                    </Tag>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
