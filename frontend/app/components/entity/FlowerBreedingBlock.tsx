import { getTranslations } from "next-intl/server";
import { chartAnchor } from "@/app/components/tools/FlowerChart";
import { FlowerPicture } from "@/app/components/tools/FlowerPicture";
import { SeedLine } from "@/app/components/tools/SeedLine";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { hasOwnMessage } from "@/i18n/messages";
import { Link } from "@/i18n/navigation";
import { resolveRefs } from "@/lib/api";
import { backendUrl } from "@/lib/backend";
import { getDataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { type BreedingPair, readFlowerBreeding } from "@/lib/flower-breeding";
import { colorDepths, crossStep } from "@/lib/flower-chart";
import { localize } from "@/lib/localize";
import { SEED_SENTENCE, seedKind, seedSource, soldNames } from "@/lib/seed-source";
import { SHOP_TABLE } from "@/lib/shop-listing";
import {
  ENTITY_KINDS,
  type Entity,
  type EntityKind,
  type EntityRef,
} from "@/types/game-data";

const BREEDING_TOOL = "/tools/flower-breeding";

interface Piece {
  key: string;
  name: string;
  icon: string | undefined;
  href: string | undefined;
}

function refOf(id: string): EntityRef | null {
  const kind = id.split(".")[0] as EntityKind;
  return ENTITY_KINDS.includes(kind) ? { kind, id } : null;
}

function Flower({ piece }: { piece: Piece }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 font-bold">
      <FlowerPicture icon={piece.icon} className="size-7" />
      {piece.href ? (
        <Link href={piece.href} className="link min-w-0 break-words">
          {piece.name}
        </Link>
      ) : (
        <span className="min-w-0 break-words">{piece.name}</span>
      )}
    </span>
  );
}

export async function FlowerBreedingBlock({ entity, locale }: { entity: Entity; locale: Locale }) {
  const [t, flowers] = await Promise.all([getTranslations("flowerPage"), getTranslations("flowers")]);
  const table = backendUrl() ? await getDataTable("flower-breeding") : null;
  const species = readFlowerBreeding(table).find((entry) =>
    entry.colors.some((color) => color.item.ref === entity.id),
  );
  const self = species?.colors.find((color) => color.item.ref === entity.id);
  if (!species || !self) return null;

  const shops = self.seed ? await getDataTable(SHOP_TABLE).catch(() => null) : null;
  const source = seedSource(species.key, self.seedName, soldNames(shops));
  const spoken = (await hasOwnMessage(locale, `flowers.${SEED_SENTENCE[seedKind(source)]}`)) ? locale : DEFAULT_LOCALE;
  const refs = species.colors.flatMap((color) => refOf(color.item.ref ?? "") ?? []);
  const found = new Map((await resolveRefs(refs)).map((entry) => [entry.id, entry] as const));
  const depth = colorDepths(species.colors, species.pairs);
  const piece = (key: string): Piece => {
    const color = species.colors.find((candidate) => candidate.key === key);
    const ref = color?.item.ref ?? "";
    const known = found.get(ref);
    return {
      key,
      name: known ? localize(known.name, locale) : localize(color?.item.name ?? {}, locale),
      icon: known?.icon,
      href: known ? entityHref(known) : undefined,
    };
  };

  const recipes = species.pairs.filter((pair) => pair.result === self.key);
  const partners = new Map<string, BreedingPair>();
  for (const pair of species.pairs) {
    if (pair.a !== self.key && pair.b !== self.key) continue;
    const partner = pair.a === self.key ? pair.b : pair.a;
    partners.set(`${partner}|${pair.result}`, pair);
  }

  const cross = (pair: BreedingPair) => {
    const step = crossStep(depth, pair.a, pair.b);
    return (
    <li key={`${pair.a}|${pair.b}|${pair.result}`} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small">
      <Flower piece={piece(pair.a)} />
      <span aria-hidden className="text-muted">+</span>
      <Flower piece={piece(pair.b)} />
      <span aria-hidden className="text-muted">→</span>
      <Flower piece={piece(pair.result)} />
      {step !== null && (
        <span className="rounded-pill bg-tile-blue px-2 py-0.5 text-micro text-sheet-ink">
          {t("step", { number: step })}
        </span>
      )}
    </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h3 className="font-display text-subhead font-extrabold">{t("howTitle")}</h3>
        {self.seed ? (
          <div className="text-small">
            <SeedLine t={flowers} name={localize(entity.name, spoken)} source={source} />
          </div>
        ) : recipes.length > 0 ? (
          <ul className="flex flex-col gap-2">{recipes.map(cross)}</ul>
        ) : (
          <p className="text-small text-muted">{t("neverBred")}</p>
        )}
      </div>
      {partners.size > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-subhead font-extrabold">{t("makesTitle")}</h3>
          <ul className="flex flex-col gap-2">{[...partners.values()].map(cross)}</ul>
        </div>
      )}
      <p className="text-small">
        <Link href={`${BREEDING_TOOL}#${chartAnchor(species.key)}`} className="link font-extrabold">
          {t("chartLink")}
        </Link>
      </p>
    </div>
  );
}
