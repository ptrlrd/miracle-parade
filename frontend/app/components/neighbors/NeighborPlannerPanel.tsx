import type { ReactNode } from "react";
import { Suspense } from "react";
import { Bug, Compass, Fish, Gem, Shell, Sprout, Trees, type LucideIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { items, label, type ItemsContext } from "@/app/components/entity/data-sections";
import { ChoicePicker, type ChoiceOption } from "@/app/components/ui/ChoicePicker";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { DataItem } from "@/lib/data-tables";
import { HashSettle } from "./HashSettle";
import { loadNeighborTables } from "./neighbor-tables";

const ICONS: Record<string, LucideIcon> = {
  mining: Gem,
  woodcutting: Trees,
  fishing: Fish,
  "bug-catching": Bug,
  beachcombing: Shell,
  harvesting: Sprout,
};

const TEXT_LINK = "link inline-flex min-h-11 items-center";

const TILE =
  "pick-tile flex min-h-22 w-full flex-col items-center gap-1 rounded-ctl bg-ground-deep px-1 pt-2 pb-1.5 text-center text-fine leading-tight font-bold hover:bg-peach focus-visible:outline-offset-[-3px]";

function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function Group({ title, list, ctx }: { title: string; list: DataItem[]; ctx: ItemsContext }) {
  if (list.length === 0) return null;
  return (
    <div className="min-w-0">
      <h4 className="mb-1.5 text-fine font-extrabold text-muted">{title}</h4>
      <ul className="flex flex-wrap gap-2">
        {list.map((item, at) => {
          const entity = item.ref ? ctx.lookup(item.ref) : undefined;
          const name = localize(entity ? entity.name : item.name, ctx.locale);
          const inner = (
            <>
              <IconTile entity={entity} size="md" />
              <span className="block">{name}</span>
            </>
          );
          return (
            <li key={at} className="w-19 min-w-min">
              {entity ? (
                <Link href={entityHref(entity)} className={TILE}>
                  {inner}
                </Link>
              ) : (
                <span className={TILE}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function FromUrl({
  searchParams,
  ...rest
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  prompt: string;
  idle: string;
  options: ChoiceOption[];
  after: ReactNode;
}) {
  const asked = (await searchParams).doing;
  return <ChoicePicker anchor="planner" param="doing" {...rest} initial={typeof asked === "string" ? asked : null} />;
}

export async function NeighborPlannerPanel({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations("neighborRules")]);
  const data = await loadNeighborTables(locale, ["neighbor-planner"]);
  const section = data.section("neighbor-planner", "islet-companions");
  if (!section) return null;
  const { ctx } = data;
  const options: ChoiceOption[] = section.rows.map((row) => {
    const skill = items(row, "skill")[0];
    const name = skill ? localize(skill.name, locale) : "";
    const english = skill ? localize(skill.name, "eng" as Locale) : "";
    const key = slugOf(english);
    const Icon = ICONS[key] ?? Compass;
    const experts = items(row, "experts");
    const enthusiasts = items(row, "enthusiasts");
    const islets = items(row, "islets");
    const none = experts.length + enthusiasts.length + islets.length === 0;
    const panel: ReactNode = (
      <div className="flex flex-col gap-3">
        <h3 className="font-display text-subhead font-extrabold">{name}</h3>
        {none ? (
          <p className="text-small">{t("picker.empty", { skill: name })}</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-3">
            <Group title={label(section.columns, "experts", locale)} list={experts} ctx={ctx} />
            <Group title={label(section.columns, "enthusiasts", locale)} list={enthusiasts} ctx={ctx} />
            <Group title={label(section.columns, "islets", locale)} list={islets} ctx={ctx} />
          </div>
        )}
      </div>
    );
    return { key, label: name, icon: <Icon aria-hidden className="size-6 shrink-0" strokeWidth={2.2} />, panel };
  });
  const after = (
    <div className="mt-1 flex flex-col">
      <Link href="/tools/neighbor-planner" className={TEXT_LINK}>
        {t("picker.compare")}
      </Link>
      <Link href="/tools/gifts" className={TEXT_LINK}>
        {t("picker.giftLead")}
      </Link>
    </div>
  );
  const props = { prompt: t("picker.prompt"), idle: t("picker.idle"), options, after };
  return (
    <div>
      <HashSettle />
      <div id="islet-companions" className="scroll-mt-28">
      <Suspense fallback={<ChoicePicker anchor="planner" param="doing" {...props} initial={null} />}>
        <FromUrl searchParams={searchParams} {...props} />
      </Suspense>
      </div>
      {["routines", "stories", "requests"].map((id) => (
        <span key={id} id={id} aria-hidden className="block h-px scroll-mt-28" />
      ))}
    </div>
  );
}
