import { Fragment, type ReactNode } from "react";
import type { SiteFormatter } from "@/i18n/format";
import type { Voices } from "@/i18n/voices";
import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { getDataMentions } from "@/lib/data-tables";
import type { FamilyDifference } from "@/lib/furniture-families";
import type { WayToGet } from "@/lib/furniture-index";
import type { SaidLine } from "@/lib/lead-line";
import { localize } from "@/lib/localize";
import { materialLines, pieceSource, pieceWay, recipeOf, sumMaterials, type MaterialLine } from "@/lib/piece-terms";
import { listingsFromMentions } from "@/lib/shop-listing";
import { tagName, tagsOf, type TagDictionary } from "@/lib/tags";
import type { Furniture } from "@/types/game-data";
import { DoughAmount } from "./DoughAmount";
import { FactRows } from "./FactRows";
import { sayLine } from "./LeadLines";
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
        size: piece.size.value ? `${piece.size.value.w} × ${piece.size.value.h}` : "",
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

export interface PieceWords {
  craft: string;
  tiles: string;
}

function Price({ way, words, format }: { way: WayToGet | null; words: PieceWords; format: SiteFormatter }) {
  if (way?.type === "craft") return <>{words.craft}</>;
  if (way?.type !== "price") return null;
  return way.dough ? <DoughAmount amount={way.amount} /> : <>{`${format.number(way.amount)} ${way.currency}`}</>;
}

export function PieceRows({
  terms,
  words,
  locale,
  format,
  colors = false,
}: {
  terms: readonly PieceTerms[];
  words: PieceWords;
  locale: Locale;
  format: SiteFormatter;
  colors?: boolean;
}) {
  return (
    <FactRows
      compared
      cutoff={terms.length}
      rows={terms.map((each) => {
        const facts = [each.how ?? each.source, each.size && `${each.size} ${words.tiles}`, colors && each.colors].filter(Boolean);
        return {
          entity: each.piece,
          facts: (
            <>
              {facts.map((fact, at) => (
                <Fragment key={at}>
                  {at > 0 && " · "}
                  {fact}
                </Fragment>
              ))}
              {each.materials.length > 0 && <span className="block">{materialText(each.materials, locale, format)}</span>}
            </>
          ),
          end: <Price way={each.way} words={words} format={format} />,
        };
      })}
    />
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

export function familyTraits(terms: readonly PieceTerms[], differs: FamilyDifference): FamilyTrait[] {
  const varies = (read: (each: PieceTerms) => string) => new Set(terms.map(read)).size > 1;
  const price = (each: PieceTerms) => (each.way?.type === "price" ? `${each.way.amount} ${each.way.currencyKey}` : (each.way?.type ?? ""));
  return [
    ...(differs === "note" ? (["note"] as const) : []),
    ...(differInColor(terms, differs) ? (["color"] as const) : []),
    ...(varies((each) => each.size) ? (["size"] as const) : []),
    ...(varies(price) ? (["price"] as const) : []),
    ...(varies((each) => each.materials.map(({ id, qty }) => `${id}:${qty}`).join()) ? (["materials"] as const) : []),
    ...(varies((each) => each.source) || terms.some((each) => each.how) ? (["source"] as const) : []),
  ];
}

export function allMaterials(terms: readonly PieceTerms[]): MaterialLine[] {
  return sumMaterials(terms.map((each) => each.materials));
}
