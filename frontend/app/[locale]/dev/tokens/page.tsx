import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { FoundCount, FoundToggle } from "@/app/components/found/FoundToggle";
import {
  Badge,
  Button,
  chipClasses,
  FieldValue,
  IconTile,
  LeafHeading,
  Rarity,
  RuledList,
  RuledRow,
  SECTION_CLASS,
  Select,
  Status,
  Tag,
  TextInput,
  UnknownSlip,
  SectionMark,
} from "@/app/components/ui";
import { listEntities, listGallery } from "@/lib/api";
import { ROUTE_SEGMENTS } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { Entity } from "@/types/game-data";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { DRAWN, type DrawnName } from "@/app/components/icons/drawn";

const DRAWN_NAMES = Object.keys(DRAWN) as DrawnName[];

const PAPER = [
  ["bg-paper", "paper"],
  ["bg-sheet", "sheet"],
  ["bg-chip", "chip"],
  ["bg-panel", "panel"],
  ["bg-panel-edge", "panel-edge"],
  ["bg-note", "note"],
] as const;

const TILES = [
  "bg-tile-pink",
  "bg-tile-blue",
  "bg-tile-green",
  "bg-tile-plum",
  "bg-tile-yellow",
  "bg-tile-coral",
] as const;

export const metadata = { title: "Design system", robots: { index: false } };

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <div className="flex flex-col gap-1 text-fine">
      <span className={`h-12 rounded-ctl border-2 border-line ${className}`} />
      {label}
    </div>
  );
}

export default async function DesignSystemPage() {
  if (process.env.NODE_ENV === "production" && process.env.MP_SHOW_DEV !== "1") notFound();
  const locale = await getLocale();
  const [neighbors, gallery, furniture] = await Promise.all([
    listEntities("neighbor"),
    listGallery(),
    listEntities("furniture"),
  ]);
  const samples: Entity[] = [...neighbors.slice(0, 3), ...gallery.slice(0, 4), ...furniture.slice(0, 2)];
  const critter = gallery.find((entity) => entity.kind === "critter");

  return (
    <div className="container-page pt-5 sm:pt-8">
      <p className="px-1 pb-3 text-muted">
        Text on the sky: <span className="text-ink">ink</span>, muted, and{" "}
        <a href="#atoms" className="link">
          a link
        </a>
        .
      </p>
      <div className="sheet flex flex-col gap-8 p-4 sm:p-[1.625rem]">
        <header>
          <h1>Design system</h1>
          <p className="mt-2 max-w-measure text-lead">
            Cream sheets on the sky, oat panels on the sheets. Baloo 2 for headings, navigation and
            buttons; Nunito for text. <span className="text-muted">Muted text beside it.</span>
          </p>
        </header>

        <section>
          <LeafHeading title="Paper" variant="article" />
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {PAPER.map(([className, label]) => (
              <Swatch key={label} className={className} label={label} />
            ))}
          </div>
        </section>

        <section>
          <LeafHeading title="Section hues and tiles" tone="furniture" variant="article" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {ROUTE_SEGMENTS.map((segment) => (
              <div key={segment} className={`${SECTION_CLASS[segment]} flex flex-col gap-1 text-fine`}>
                <span className="flex h-12 items-center justify-center rounded-ctl bg-section font-display font-extrabold text-snow">
                  {segment}
                </span>
                <span className="flex items-center gap-2">
                  <SectionMark tone={segment} className="size-[1.625rem]" />
                  <span className="font-extrabold text-section-text">label text</span>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {TILES.map((tile) => (
              <Swatch key={tile} className={tile} label={tile.replace("bg-", "")} />
            ))}
          </div>
        </section>

        <section>
          <LeafHeading title="Drawn icons" tone="currencies" variant="article" />
          <ul className="grid grid-cols-4 gap-x-3 gap-y-4 sm:grid-cols-7">
            {DRAWN_NAMES.map((name) => (
              <li key={name} className="flex flex-col items-center gap-1.5 text-fine">
                <ArtMark name={name} className="size-[4.5rem]" />
                <span className="flex items-center gap-1.5">
                  <ArtMark name={name} className="size-7" />
                  {name}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <LeafHeading title="Type" tone="starsea" variant="article" />
          <p className="font-display text-hero font-extrabold">Hero 60</p>
          <h1>Title, the h1</h1>
          <h2>Heading, the h2</h2>
          <h3>Subhead, the h3</h3>
          <p className="text-lead">Lead text for descriptions.</p>
          <p>Body text. Figures are tabular in tables: 1,280 and 450.</p>
          <p className="text-fine text-muted">Fine print, muted.</p>
        </section>

        <section id="atoms">
          <LeafHeading title="Atoms" tone="recipes" variant="article" />
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="quiet">Quiet</Button>
            <Button disabled>Disabled</Button>
            <button type="button" aria-pressed className={chipClasses({ pressed: true })}>
              Chip on
            </button>
            <button type="button" aria-pressed={false} className={chipClasses()}>
              Chip
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Tag>Fish</Tag>
            <Tag>
              <Rarity rarity={3} />
            </Tag>
            <Tag>
              <Rarity rarity={null} />
            </Tag>
            <Badge>12</Badge>
            <UnknownSlip />
            <Status kind="added">Added</Status>
            <Status kind="verified">Verified</Status>
            <Status kind="updated">Updated</Status>
            <Status kind="curated">Curated</Status>
            <Status kind="corrected">Corrected</Status>
            <Status kind="sample">Sample</Status>
          </div>
          <div className="mt-3 flex max-w-xl flex-wrap items-center gap-2">
            <TextInput placeholder="Text input" className="flex-1" />
            <Select defaultValue="a">
              <option value="a">Select</option>
              <option value="b">Another</option>
            </Select>
          </div>
        </section>

        <section>
          <LeafHeading title="Art tiles and the found mark" tone="neighbors" variant="article" />
          <ul className="flex flex-wrap items-end gap-3">
            {samples.map((entity) => (
              <li key={entity.id} className="flex flex-col items-center gap-1 text-fine font-extrabold">
                <IconTile entity={artSource(entity)} size="lg" />
                {localize(entity.name, locale)}
                <FoundToggle id={entity.id} kind={entity.kind} name={localize(entity.name, locale)} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-fine text-muted">
            <FoundCount ids={samples.map((entity) => entity.id)} /> of these are marked found.
          </p>
          {samples[0] && (
            <FoundToggle
              variant="pill"
              id={samples[0].id}
              kind={samples[0].kind}
              name={localize(samples[0].name, locale)}
              className="mt-2"
            />
          )}
        </section>

        {critter && critter.kind === "critter" && (
          <section className="max-w-md">
            <LeafHeading title="Fields and rows" variant="article" />
            <RuledList>
              <RuledRow label="Sell price">
                <FieldValue field={critter.sellPrice} />
              </RuledRow>
              <RuledRow label="Unknown value">
                <FieldValue field={{ value: null }} />
              </RuledRow>
            </RuledList>
          </section>
        )}
      </div>
    </div>
  );
}
