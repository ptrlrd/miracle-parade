import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import type { LeadLine, LineLink } from "@/lib/lead-line";
import type { Banner, Localized } from "@/types/game-data";

export const POOLS_TABLE = "starsea-call-pools";
const OMNIDEX_TABLE = "omnidex";
const SEASON_TABLE = "season-of-snowfall";
const SERVICES_TABLE = "neighbor-services";
const RANKS_TABLE = "ranks-and-collectibles";
const LETTERS_TABLE = "letters";
export const TERM_TABLES = [POOLS_TABLE, OMNIDEX_TABLE, SEASON_TABLE, SERVICES_TABLE, RANKS_TABLE, LETTERS_TABLE] as const;

const VOUCHER = "Omni-Voucher";
const KUDOS = "Kudos Jelly";
const EXPLAINED: ReadonlySet<string> = new Set([VOUCHER, "Yarn", "Block", "Curio Cloth", "Curio Block", KUDOS]);
const UNCOUNTED: ReadonlySet<string> = new Set(["Yarn", "Curio Cloth", KUDOS]);
const SET_QUALITIES: ReadonlySet<string> = new Set(["Miracle", "Stellar"]);
const MINICORNER = "MiniCorner";
const CARD_PREFIX = "Inspo Card: ";

type Row = Record<string, DataCell>;
type Tables = Readonly<Record<string, DataTable | null | undefined>>;

export function isExplained(name: string | undefined): boolean {
  return EXPLAINED.has(name ?? "");
}

export interface QualityTerms {
  quality: Localized;
  gives: number[];
  costs: number[];
}

export interface CurrencyTerms {
  earn: LeadLine[];
  spend: LeadLine[];
  qualities: QualityTerms[];
}

export const NOTHING: CurrencyTerms = { earn: [], spend: [], qualities: [] };

const items = (cell: DataCell): DataItem[] => (Array.isArray(cell) ? cell : []);
const words = (cell: DataCell): Localized =>
  typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
const sum = (numbers: readonly number[]) => numbers.reduce((total, each) => total + each, 0);
const number = (cell: DataCell): number => (typeof cell === "number" ? cell : 0);
const distinct = (numbers: readonly number[]) => [...new Set(numbers)].sort((a, b) => b - a);

function sectionOf(tables: Tables, table: string, id: string): DataSection | undefined {
  return tables[table]?.sections.find((section) => section.id === id);
}

function amountOf(cell: DataCell, name: string): number {
  return sum(items(cell).filter((item) => item.name.eng === name).map((item) => item.qty ?? 1));
}

export function counted(name: string): string {
  return UNCOUNTED.has(name) ? name : `${name}s`;
}

export function eitherOf(numbers: readonly number[]): string {
  return new Intl.ListFormat("en", { type: "disjunction" }).format(numbers.map(String));
}

function poolLinks(pools: readonly Banner[], sections: readonly DataSection[]): LineLink[] {
  return pools
    .filter((pool) => pool.tables.some((pick) => pick.table === POOLS_TABLE && sections.some(({ id }) => id === pick.section)))
    .map((pool) => ({ text: pool.name, href: `/starsea-call/${pool.slug}` }));
}

const exchangeOf = (pool: DataSection) => pool.id.replace("pool-", "exchange-");
const idOf = (row: Row) => {
  const [item] = items(row.item);
  return item?.ref ?? item?.name.eng ?? "";
};

function isPiece(row: Row): boolean {
  const ref = items(row.item)[0]?.ref ?? "";
  return ref.startsWith("clothing.") || ref.startsWith("furniture.");
}

function namesTogether(names: readonly string[]): string {
  const list = new Intl.ListFormat("en");
  if (!names.every((name) => name.startsWith(CARD_PREFIX))) return list.format(names);
  const pieces = list.format(names.map((name) => name.slice(CARD_PREFIX.length)));
  return `${names.length > 1 ? "Inspo Cards" : "the Inspo Card"} for ${pieces}`;
}

function alsoSold(rows: readonly Row[]): LeadLine[] {
  if (rows.length === 0) return [];
  const prices = distinct(rows.map((row) => number(row.price)));
  const list = prices
    .map((price) => {
      const names = rows.filter((row) => row.price === price).map((row) => items(row.item)[0]?.name.eng ?? "");
      return `${namesTogether(names)} (${price}${names.length > 1 ? " each" : ""})`;
    })
    .join(", ");
  return [{ key: "currencyTerms.alsoSold", values: { items: list } }];
}

function callTerms(name: string, tables: Tables, pools: readonly Banner[]): CurrencyTerms {
  const all = tables[POOLS_TABLE]?.sections ?? [];
  const paying = all.filter(
    (section) => section.id.startsWith("pool-") && section.rows.length > 0 && section.rows.every((row) => amountOf(row.item, name) > 0),
  );
  if (paying.length === 0) return NOTHING;
  const amounts = paying.flatMap((section) => section.rows.map((row) => amountOf(row.item, name)));
  const exchanges = paying.flatMap((pool) => all.find((section) => section.id === exchangeOf(pool)) ?? []);
  const rows = exchanges.flatMap((section) => section.rows);
  const pieces = rows.filter(isPiece);
  const totals = exchanges.map((section) => sum(section.rows.filter(isPiece).map((row) => number(row.price))));
  const counts = exchanges.map((section) => section.rows.filter(isPiece).length);
  const once = pieces.length > 0 && pieces.every((row) => row.limit === 1);
  const same = new Set(totals).size === 1 && new Set(counts).size === 1;
  return {
    earn: [
      {
        key: "currencyTerms.callPays",
        values: { min: Math.min(...amounts), max: Math.max(...amounts), name: counted(name) },
        links: { pools: poolLinks(pools, paying) },
      },
      { key: "currencyTerms.noDuplicates", values: { name: counted(name) } },
    ],
    spend: [
      ...(pieces.length > 0
        ? [
            {
              key: once ? "currencyTerms.pieceOnce" : "currencyTerms.piece",
              values: { prices: eitherOf(distinct(pieces.map((row) => number(row.price))).reverse()), name: counted(name) },
            } as const,
          ]
        : []),
      ...(same && totals[0] > 0
        ? [{ key: "currencyTerms.oneOfEach", values: { count: counts[0], total: totals[0], pools: exchanges.length, name: counted(name) } } as const]
        : []),
      ...alsoSold(rows.filter((row) => !isPiece(row))),
      { key: "currencyTerms.keeps" },
    ],
    qualities: [],
  };
}

function duplicateTerms(name: string, tables: Tables, pools: readonly Banner[]): CurrencyTerms {
  const all = tables[POOLS_TABLE]?.sections ?? [];
  const exchanges = all.filter(
    (section) => section.id.startsWith("exchange-") && section.rows.some((row) => amountOf(row.currency, name) > 0),
  );
  const giving = all.filter(
    (section) =>
      section.id.startsWith("pool-") &&
      section.rows.some((row) => number(row.duplicate) > 0) &&
      exchanges.some((exchange) => exchange.id === exchangeOf(section)),
  );
  if (giving.length === 0) return NOTHING;
  const given = giving.flatMap((section) => section.rows);
  const inPool = new Set(given.map(idOf));
  const sold = exchanges.flatMap((section) => section.rows);
  const pieces = sold.filter((row) => inPool.has(idOf(row)));
  const qualities = new Map<string, QualityTerms>();
  for (const row of given) {
    const quality = words(row.quality);
    if (quality.eng && !qualities.has(quality.eng)) {
      const alike = (other: Row) => words(other.quality).eng === quality.eng;
      qualities.set(quality.eng, {
        quality,
        gives: distinct(given.filter(alike).map((each) => number(each.duplicate))),
        costs: distinct(pieces.filter(alike).map((each) => number(each.price))),
      });
    }
  }
  const sets = exchanges.map((section) =>
    section.rows.filter((row) => row.limit === 1 && SET_QUALITIES.has(words(row.quality).eng ?? "") && inPool.has(idOf(row))),
  );
  const costs = sets.map((rows) => sum(rows.map((row) => number(row.price))));
  const wholeSet = sets.every((rows) => rows.length === sets[0].length && rows.every(isPiece)) && new Set(costs).size === 1;
  const clothing = pieces.some((row) => idOf(row).startsWith("clothing."));
  const others = sold.filter((row) => !inPool.has(idOf(row)));
  const once = new Map(others.map((row) => [idOf(row), row]));
  return {
    earn: [
      {
        key: "currencyTerms.duplicate",
        values: { name: counted(name) },
        links: { pools: poolLinks(pools, giving) },
      },
    ],
    spend: [
      ...(clothing && wholeSet
        ? [{ key: "currencyTerms.set", values: { count: sets[0].length, total: costs[0], name: counted(name) } } as const]
        : []),
      ...alsoSold([...once.values()]),
      { key: "currencyTerms.keeps" },
    ],
    qualities: [...qualities.values()],
  };
}

function voucherTerms(tables: Tables): CurrencyTerms {
  const byCategory = new Map<string, number>();
  for (const row of sectionOf(tables, OMNIDEX_TABLE, "collection-milestones")?.rows ?? []) {
    const category = words(row.category).eng;
    const paid = amountOf(row.reward, VOUCHER);
    if (category && paid > 0) byCategory.set(category, (byCategory.get(category) ?? 0) + paid);
  }
  const season = (sectionOf(tables, SEASON_TABLE, "omnidex")?.rows ?? []).filter((row) => amountOf(row.reward, VOUCHER) > 0);
  const prices = (sectionOf(tables, SERVICES_TABLE, "giftarium")?.rows ?? []).flatMap((row) => amountOf(row.price, VOUCHER) || []);
  return {
    earn: [
      ...(byCategory.size > 0
        ? [
            {
              key: "currencyTerms.milestones",
              values: {
                total: sum([...byCategory.values()]),
                list: [...byCategory].map(([category, paid]) => `${category} ${paid}`).join(", "),
              },
            } as const,
          ]
        : []),
      ...(season.length > 0
        ? [
            {
              key: "currencyTerms.seasonMilestones",
              values: {
                total: sum(season.map((row) => amountOf(row.reward, VOUCHER))),
                steps: new Intl.ListFormat("en").format(season.map((row) => String(number(row.entries)))),
              },
            } as const,
          ]
        : []),
    ],
    spend:
      prices.length > 0
        ? [
            {
              key: "currencyTerms.giftarium",
              values: { count: prices.length, min: Math.min(...prices), max: Math.max(...prices), total: sum(prices) },
            },
          ]
        : [],
    qualities: [],
  };
}

function kudosTerms(tables: Tables): CurrencyTerms {
  const likes = (sectionOf(tables, RANKS_TABLE, "minicorner-like-rewards")?.rows ?? []).flatMap((row) => {
    const paid = amountOf(row.rewards, KUDOS);
    return paid > 0 ? [{ likes: number(row.likes), paid }] : [];
  });
  const mail = (tables[LETTERS_TABLE]?.sections ?? [])
    .flatMap((section) => section.rows)
    .find((row) => words(row.from).eng === MINICORNER && amountOf(row.gift, KUDOS) > 0);
  return {
    earn: [
      ...(likes.length > 0
        ? [
            {
              key: "currencyTerms.likes",
              values: {
                total: sum(likes.map(({ paid }) => paid)),
                list: new Intl.ListFormat("en").format(
                  likes.map((step, at) => `${step.paid}${at > 0 ? " more" : ""} at ${step.likes}${at > 0 ? "" : " Likes"}`),
                ),
              },
            } as const,
          ]
        : []),
      ...(mail ? [{ key: "currencyTerms.joining", values: { paid: amountOf(mail.gift, KUDOS) } } as const] : []),
    ],
    spend: [],
    qualities: [],
  };
}

export function currencyTerms(name: string | undefined, tables: Tables, pools: readonly Banner[]): CurrencyTerms {
  if (!name || !isExplained(name)) return NOTHING;
  if (name === VOUCHER) return voucherTerms(tables);
  if (name === KUDOS) return kudosTerms(tables);
  const calls = callTerms(name, tables, pools);
  return calls.earn.length > 0 ? calls : duplicateTerms(name, tables, pools);
}
