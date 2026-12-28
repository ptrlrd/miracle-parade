import type { Locale } from "@/i18n/locales";
import type { Voices } from "@/i18n/voices";
import { listEntities } from "@/lib/api";
import { currencyTerms, eitherOf, isExplained, NOTHING, TERM_TABLES, type CurrencyTerms, type QualityTerms } from "@/lib/currency-terms";
import { counted } from "@/lib/plural";
import { entitiesById } from "@/lib/data-blocks";
import { getDataTable, type DataSection } from "@/lib/data-tables";
import type { LeadLine } from "@/lib/lead-line";
import { localize } from "@/lib/localize";
import { exchangeRate, poolTerms, type PoolTerms } from "@/lib/pool-terms";
import { onlyPublic, tableRows } from "@/lib/public-rows";
import type { Currency, Entity } from "@/types/game-data";
import { sayLine } from "./LeadLines";
import { EntityLink, SubHeading } from "./sections";
import { Spoken } from "./Spoken";

const LUCASPROUT = "Lucasprout";
const FULL_YARN_SET = 745;
const CURRENCIES_TABLE = "currencies";

export async function loadCurrencyTerms(currency: Currency): Promise<CurrencyTerms> {
  if (!isExplained(currency.name.eng)) return NOTHING;
  const [pools, tables] = await Promise.all([
    listEntities("banner").catch(() => []),
    Promise.all(TERM_TABLES.map((key) => getDataTable(key).catch(() => null))),
  ]);
  const lookup = await entitiesById(tableRows(tables));
  return currencyTerms(
    currency.name.eng,
    Object.fromEntries(TERM_TABLES.map((key, at) => [key, tables[at] && onlyPublic(tables[at], (id) => lookup(id) !== undefined)])),
    pools,
  );
}

export function TermLines({ lines, say, locale }: { lines: readonly LeadLine[]; say: Voices["say"]; locale: Locale }) {
  if (lines.length === 0) return null;
  return (
    <ul className="prose-links mb-4 flex max-w-measure flex-col gap-1.5 last:mb-0">
      {lines.map((line, at) => (
        <li key={at}>{sayLine(line, say, locale)}</li>
      ))}
    </ul>
  );
}

function Pairs({ rows }: { rows: readonly { key: string; label: string; value: string }[] }) {
  return (
    <dl className="grid max-w-[35rem] grid-cols-[minmax(7rem,34%)_minmax(0,1fr)] gap-x-3.5 text-small">
      {rows.map((row, at) => (
        <div key={row.key} className={`col-span-full grid grid-cols-subgrid ${at > 0 ? "border-t border-line" : ""}`}>
          <dt className="min-w-0 py-1.5 font-extrabold text-muted">{row.label}</dt>
          <dd className="py-1.5 tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function QualityRows({ qualities, say, locale }: { qualities: readonly QualityTerms[]; say: Voices["say"]; locale: Locale }) {
  const voice = say("currencyTerms.quality", "currencyTerms.byQuality");
  return (
    <Spoken locale={voice.locale}>
      <SubHeading>{voice.t("currencyTerms.byQuality")}</SubHeading>
      <Pairs
        rows={qualities.map(({ quality, gives, costs }) => ({
          key: quality.eng ?? "",
          label: localize(quality, locale),
          value: voice.t("currencyTerms.quality", { gives: eitherOf(gives), costs: eitherOf(costs) }),
        }))}
      />
    </Spoken>
  );
}

export interface LoadedPool {
  terms: PoolTerms;
  rate: number | null;
}

export async function loadPoolTerms(sections: readonly DataSection[], cost: Entity | undefined): Promise<LoadedPool | null> {
  const pageOf = await entitiesById(sections.flatMap((section) => section.rows));
  const shown = onlyPublic({ sections: [...sections] }, (id) => pageOf(id) !== undefined).sections;
  const terms = poolTerms(
    shown.find(({ id }) => id.startsWith("pool-")),
    shown.find(({ id }) => id.startsWith("exchange-")),
  );
  if (!terms) return null;
  return { terms, rate: exchangeRate(await getDataTable(CURRENCIES_TABLE).catch(() => null), cost?.name.eng, LUCASPROUT) };
}

export function PoolTermsBody({ loaded, cost, say }: { loaded: LoadedPool; cost: Entity; say: Voices["say"] }) {
  const { terms, rate } = loaded;
  const voice = say("poolTerms.cost", "poolTerms.chances");
  const name = voice.locale === "eng" ? counted(terms.currency.eng ?? "") : localize(terms.currency, voice.locale);
  const percent = (chance: number) => voice.format.number(chance / 100, { style: "percent", maximumFractionDigits: 2 });
  return (
    <Spoken locale={voice.locale}>
      <p className="prose-links mb-3 max-w-measure text-base leading-[1.6] sm:text-lead">
        {voice.t.rich("poolTerms.cost", {
          cost: () => <EntityLink entity={cost} spoken={voice.locale} />,
          rate: rate ?? 0,
          min: terms.min,
          max: terms.max,
          name,
        })}{" "}
        {voice.t("poolTerms.onlyBundles", { name })}
      </p>
      <SubHeading>{voice.t("poolTerms.chances")}</SubHeading>
      <Pairs
        rows={terms.bundles.map(({ amounts, chance, total }) => ({
          key: String(amounts[0]),
          label: `${eitherOf(amounts)} ${name}`,
          value:
            amounts.length === 1
              ? percent(chance)
              : voice.t("poolTerms.each", { chance: percent(chance), total: percent(total) }),
        }))}
      />
      {terms.count > 0 && (
        <p className="mt-3 max-w-measure text-small">
          {voice.t("poolTerms.all", { count: terms.count, total: terms.total, name })}
          {terms.total === FULL_YARN_SET && ` ${voice.t("poolTerms.estimate", { name })}`}
        </p>
      )}
    </Spoken>
  );
}
