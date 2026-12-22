import { getTranslations } from "next-intl/server";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { IconTile, UnknownSlip } from "@/app/components/ui";
import { getSiteFormatter } from "@/i18n/server-format";
import { Link } from "@/i18n/navigation";
import { levelAnchor, type ChefLevelGroup, type DishNeed, type LevelDish } from "@/lib/chef-levels";
import type { PriceRange } from "@/lib/profit";
import { DOUGH_ICON } from "@/lib/site";
import type { LevelCardInput } from "./level-card";
import { ShareLevel } from "./ShareLevel";

const WORDMARK = "miracleparade.com";

type Translate = (key: string, values?: Record<string, string | number>) => string;
type Formatter = Awaited<ReturnType<typeof getSiteFormatter>>;

function priceWords(price: PriceRange, t: Translate, format: Formatter, currency: string): { short: string; long: string } {
  const low = format.number(price.low);
  if (price.high === undefined) {
    return { short: t("chefLevels.priceFrom", { low }), long: t("recipeFinder.sellsFrom", { low, currency }) };
  }
  if (price.high === price.low) {
    return { short: low, long: t("recipeFinder.sells", { amount: low, currency }) };
  }
  const high = format.number(price.high);
  return {
    short: t("chefLevels.priceRange", { low, high }),
    long: t("recipeFinder.sellsAbout", { low, high, currency }),
  };
}

function needName(need: DishNeed, t: Translate): string {
  const name = need.parts.map((part) => part.name).join(" / ");
  return need.qty > 1 ? t("chefLevels.needTimes", { name, count: need.qty }) : name;
}

function NeedChip({ need, t }: { need: DishNeed; t: Translate }) {
  const pictures = need.parts.filter((part) => part.art).slice(0, 2);
  return (
    <li
      className={
        pictures.length > 0
          ? "inline-flex min-h-8 items-center gap-1.5 rounded-ctl border-2 border-line bg-chip py-0.5 pr-2.5 pl-0.5 text-fine leading-tight font-bold"
          : "inline-flex min-h-8 items-center rounded-ctl border-2 border-line bg-chip px-2.5 py-0.5 text-fine leading-tight font-bold"
      }
    >
      {pictures.length > 0 && (
        <span className="flex -space-x-2">
          {pictures.map((part) => (
            <IconTile key={part.key} entity={part.art} size="xs" className="rounded-full" />
          ))}
        </span>
      )}
      <span>{needName(need, t)}</span>
    </li>
  );
}

function DishRow({ dish, t, format, currency }: { dish: LevelDish; t: Translate; format: Formatter; currency: string }) {
  const price = dish.price ? priceWords(dish.price, t, format, currency) : null;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 gap-y-2.5 rounded-tile border-2 border-line bg-paper p-2.5 sm:p-3">
      <IconTile entity={dish.art} size="lg" />
      <div className="flex min-w-0 flex-col justify-center gap-1">
        <Link href={dish.href} className="link font-display text-subhead leading-tight font-extrabold text-pretty">
          {dish.name}
        </Link>
        <p className="flex flex-wrap items-center gap-x-1.5 text-fine font-bold text-muted">
          {dish.station && <span>{dish.station}</span>}
          {dish.station && <span aria-hidden>·</span>}
          {price ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <span aria-hidden>{price.short}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={DOUGH_ICON} alt="" loading="lazy" decoding="async" className="size-3.5 flex-none" />
              <span className="sr-only">{price.long}</span>
            </span>
          ) : (
            <UnknownSlip />
          )}
        </p>
      </div>
      {dish.needs.length > 0 && (
        <ul aria-label={t("chefLevels.ingredients")} className="col-span-2 flex flex-wrap gap-1">
          {dish.needs.map((need, at) => (
            <NeedChip key={at} need={need} t={t} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function levelHeading(level: number | null, t: Translate): string {
  return level === null ? t("chefLevels.other") : t("recipeFinder.chefLevel", { level });
}

function shareCard(
  group: ChefLevelGroup,
  t: Translate,
  format: Formatter,
  currency: string,
  footer: string,
): LevelCardInput {
  return {
    number: group.level === null ? null : format.number(group.level),
    heading: levelHeading(group.level, t),
    subtitle: group.level === null ? t("chefLevels.otherShort") : (group.title ?? ""),
    countLabel: t("chefLevels.dishes", { count: group.dishes.length }),
    note: group.requirement ? t("chefLevels.reach", { requirement: group.requirement }) : "",
    footer,
    wordmark: WORDMARK,
    dishes: group.dishes.map((dish) => ({
      name: dish.name,
      icon: dish.art.icon ?? null,
      facts: [
        dish.station ?? "",
        dish.price ? `${priceWords(dish.price, t, format, currency).short} ${currency}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      parts: dish.needs.map((need) => ({
        name: needName(need, t),
        icon: need.parts.find((part) => part.art?.icon)?.art?.icon ?? null,
      })),
    })),
  };
}

export async function ChefLevelSection({ group, game }: { group: ChefLevelGroup; game: string }) {
  const [translate, format] = await Promise.all([getTranslations(), getSiteFormatter()]);
  const t = translate as unknown as Translate;
  const currency = t("profit.dough");
  const anchor = levelAnchor(group.level);
  const heading = levelHeading(group.level, t);
  const headingId = `${anchor}-title`;
  const card = shareCard(group, t, format, currency, `${game} · ${t("chefLevels.title")}`);
  return (
    <section
      id={anchor}
      aria-labelledby={headingId}
      className="scroll-mt-24 rounded-tile border-b-[5px] border-panel-edge bg-panel p-3 sm:rounded-panel sm:p-4"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {group.level === null ? (
          <ArtMark name="pot" className="size-16 flex-none sm:size-20" />
        ) : (
          <span
            aria-hidden
            className="grid size-16 flex-none place-items-center rounded-tile border-b-4 border-panel-edge bg-section-bright pt-1 font-display text-hero leading-none font-extrabold text-sheet-ink tabular-nums sm:size-20"
          >
            {format.number(group.level)}
          </span>
        )}
        <div className="min-w-0 flex-1 basis-48">
          <h2 id={headingId} className="text-heading">
            {heading}
          </h2>
          <p className="mt-0.5 text-small font-bold text-muted">
            {[group.level === null ? null : group.title, t("chefLevels.dishes", { count: group.dishes.length })]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {group.level === null ? (
            <p className="mt-1 max-w-measure text-fine text-muted">{t("chefLevels.otherNote")}</p>
          ) : (
            <>
              {group.unlocks && (
                <p className="mt-1 max-w-measure text-fine text-muted">
                  {t("chefLevels.unlocks", { unlocks: group.unlocks })}
                </p>
              )}
              {group.requirement && (
                <p className="mt-1 max-w-measure text-fine text-muted">
                  {t("chefLevels.reach", { requirement: group.requirement })}
                </p>
              )}
            </>
          )}
        </div>
        <ShareLevel
          card={card}
          anchor={anchor}
          labels={{
            button: t("chefLevels.share"),
            title: t("chefLevels.shareTitle", { level: heading }),
            alt: t("chefLevels.shareAlt", { level: heading }),
            post: t("chefLevels.sharePost", { level: heading, game }),
          }}
        />
      </header>
      <ul className="mt-3.5 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {group.dishes.map((dish) => (
          <DishRow key={dish.key} dish={dish} t={t} format={format} currency={currency} />
        ))}
      </ul>
    </section>
  );
}
