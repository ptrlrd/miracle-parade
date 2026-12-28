import { Fragment, type ReactNode } from "react";
import type { SiteFormatter } from "@/i18n/format";
import type { Voice, Voices } from "@/i18n/voices";
import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { getDataMentions } from "@/lib/data-tables";
import type { FamilyDifference } from "@/lib/furniture-families";
import type { WayToGet } from "@/lib/furniture-index";
import type { SaidLine } from "@/lib/lead-line";
import { localize } from "@/lib/localize";
import { materialLines, pieceSource, pieceWay, recipeOf, sumMaterials, type MaterialLine } from "@/lib/piece-terms";
import { listingsFromMentions } from "@/lib/shop-listing";
import { NO_BREAK_SPACE, sizeText } from "@/lib/size-text";
import { tagName, tagsOf, type TagDictionary } from "@/lib/tags";
import type { Furniture } from "@/types/game-data";
import { DoughAmount } from "./DoughAmount";
import { FactRows } from "./FactRows";
import { sayLine } from "./LeadLines";
import { Spoken } from "./Spoken";
import { exactLead } from "./source-lines";

export interface PieceTerms {
  piece: Furniture;
  way: WayToGet | null;
  source: string;
  how: ReactNode;
  size: string;
  colors: string;
  materials: MaterialLine[];
}

export async function pieceTerms(
  pieces: readonly Furniture[],
  dictionary: TagDictionary,
  say: Voices["say"],
  locale: Locale,
  tiles: string,
): Promise<PieceTerms[]> {
  const [neighbors, mentions, recipes] = await Promise.all([
    listEntities("neighbor").catch(() => []),
    Promise.all(pieces.map((piece) => getDataMentions(piece.id).catch(() => []))),
    resolveRefs(pieces.flatMap((piece) => (piece.recipe ? [piece.recipe] : []))).catch(() => []),
  ]);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const used = new Map(recipes.flatMap((recipe) => recipe.materials.map(({ item }) => [item.id, item] as const)));
  const items = await resolveRefs([...used.values()]).catch(() => []);
  const itemById = new Map(items.map((item) => [item.id, item]));
  return Promise.all(
    pieces.map(async (piece, at) => {
      const listings = listingsFromMentions(piece.id, mentions[at], locale);
      const way = pieceWay(piece, listings, locale);
      const exact = way?.type === "source" ? await exactLead(piece, mentions[at]) : null;
      return {
        piece,
        way,
        source: pieceSource(piece, listings, locale, neighbors),
        how: exact ? sayLine({ ...exact.short, links: withoutHrefs(exact.short.links) }, say, locale) : null,
        size: piece.size.value ? sizeText(piece.size.value, tiles) : "",
        colors: tagsOf(piece.colors)
          .map((id) => tagName(dictionary, id, locale))
          .join(", "),
        materials: way?.type === "craft" ? materialLines(recipeOf(piece, recipeById)?.materials ?? [], itemById) : [],
      };
    }),
  );
}

function withoutHrefs(links: SaidLine["links"]): SaidLine["links"] {
  return Object.fromEntries(
    Object.entries(links ?? {}).map(([name, link]) => [name, "text" in link ? { text: link.text } : link]),
  );
}

export function materialText(lines: readonly MaterialLine[], locale: Locale, format: SiteFormatter): string {
  return lines.map(({ name, qty }) => `${localize(name, locale)} ×${format.number(qty)}`).join(", ");
}


function Price({ way, craft, format }: { way: WayToGet | null; craft: string; format: SiteFormatter }) {
  if (way?.type === "craft") return <>{craft}</>;
  if (way?.type !== "price") return null;
  return way.dough ? <DoughAmount amount={way.amount} /> : <>{`${format.number(way.amount)} ${way.currency}`}</>;
}

function hasWordedPrice(terms: readonly PieceTerms[]): boolean {
  return terms.some(({ way }) => way?.type === "craft" || (way?.type === "price" && !way.dough));
}

function Facts({ facts }: { facts: readonly ReactNode[] }) {
  return facts.filter(Boolean).map((fact, at) => (
    <Fragment key={at}>
      {at > 0 && `${NO_BREAK_SPACE}· `}
      {fact}
    </Fragment>
  ));
}

export function PieceRows({
  terms,
  craft,
  locale,
  format,
}: {
  terms: readonly PieceTerms[];
  craft: string;
  locale: Locale;
  format: SiteFormatter;
}) {
  return (
    <FactRows
      compared
      wideEnds={hasWordedPrice(terms)}
      cutoff={terms.length}
      rows={terms.map((each) => ({
        entity: each.piece,
        facts: (
          <>
            <Facts facts={[each.how ?? each.source, each.size]} />
            {each.materials.length > 0 && <span className="block">{materialText(each.materials, locale, format)}</span>}
          </>
        ),
        end: <Price way={each.way} craft={craft} format={format} />,
      }))}
    />
  );
}

export function FamilyRows({
  terms,
  current,
  voice,
  craft,
  locale,
  format,
  colors,
}: {
  terms: readonly PieceTerms[];
  current: string;
  voice: Voice;
  craft: string;
  locale: Locale;
  format: SiteFormatter;
  colors: boolean;
}) {
  const [first] = terms;
  const differs = familyDifferences(terms);
  const factsOf = (each: PieceTerms, wanted: boolean): ReactNode[] => [
    wanted && colors && each.colors,
    differs.source === wanted && (each.how ?? each.source),
    differs.size === wanted && each.size,
    differs.materials === wanted && materialText(each.materials, locale, format),
  ];
  const sharedPrice = !differs.price && first.way !== null && first.way.type !== "source";
  const shared = [
    ...factsOf(first, false),
    sharedPrice && <Price way={first.way} craft={craft} format={format} />,
  ].filter(Boolean);
  return (
    <>
      {shared.length > 0 && (
        <p className="mb-2 max-w-measure text-small">
          <b className="font-extrabold">
            <Spoken locale={voice.locale}>{voice.t("detail.family.shared")}</Spoken>
          </b>{" "}
          <Facts facts={shared} />
        </p>
      )}
      <FactRows
        compared
        wideEnds={differs.price}
        cutoff={terms.length}
        rows={terms.map((each) => {
          const facts = factsOf(each, true).filter(Boolean);
          return {
            entity: each.piece,
            facts: facts.length > 0 ? <Facts facts={facts} /> : undefined,
            end: differs.price ? <Price way={each.way} craft={craft} format={format} /> : undefined,
            current:
              each.piece.id === current ? (
                <Spoken locale={voice.locale}>{voice.t("detail.family.thisOne")}</Spoken>
              ) : undefined,
          };
        })}
      />
    </>
  );
}

export const FAMILY_TRAITS = ["note", "color", "size", "price", "materials", "source"] as const;
export type FamilyTrait = (typeof FAMILY_TRAITS)[number];

const PLAIN_COLORS: ReadonlySet<string> = new Set(
  "white black gray red orange yellow green blue purple pink brown teal gold silver".split(" "),
);

function tagsFitTheName(piece: Furniture): boolean {
  const tags = tagsOf(piece.colors);
  const named = (piece.name.eng ?? "").toLowerCase().split(/\s+/).filter((word) => PLAIN_COLORS.has(word));
  return tags.length > 0 && named.every((color) => tags.includes(`color:${color}`));
}

function differInColor(terms: readonly PieceTerms[], differs: FamilyDifference): boolean {
  if (differs === "number") return false;
  const kinds = new Set(terms.map(({ piece }) => [...tagsOf(piece.colors)].sort().join()));
  return kinds.size === terms.length && terms.every(({ piece }) => tagsFitTheName(piece));
}

export function familyDifferences(terms: readonly PieceTerms[]): Record<"size" | "price" | "materials" | "source", boolean> {
  const varies = (read: (each: PieceTerms) => string) => new Set(terms.map(read)).size > 1;
  return {
    size: varies((each) => each.size),
    price: varies(({ way }) => (way?.type === "price" ? `${way.amount} ${way.currencyKey}` : (way?.type ?? ""))),
    materials: varies((each) => each.materials.map(({ id, qty }) => `${id}:${qty}`).join()),
    source: varies((each) => each.source) || terms.some((each) => each.how),
  };
}

export function familyTraits(terms: readonly PieceTerms[], differs: FamilyDifference): FamilyTrait[] {
  const varies = familyDifferences(terms);
  return [
    ...(differs === "note" ? (["note"] as const) : []),
    ...(differInColor(terms, differs) ? (["color"] as const) : []),
    ...(["size", "price", "materials", "source"] as const).filter((trait) => varies[trait]),
  ];
}

export function allMaterials(terms: readonly PieceTerms[]): MaterialLine[] {
  return sumMaterials(terms.map((each) => each.materials));
}
