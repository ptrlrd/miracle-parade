import type { ReactNode } from "react";
import { Armchair, Star, X } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EntryCard, EntryPicture, EntryTag } from "@/app/components/ui/EntryCard";
import { Link } from "@/i18n/navigation";
import {
  compositeIcons,
  pieceCount,
  vignetteSize,
  type FieldLabels,
  type TileItem,
  type VignetteGroup,
  type VignetteTile,
} from "@/lib/vignettes";

type Say = Awaited<ReturnType<typeof getTranslations<"vignettes">>>;

function Stars({ count, say }: { count: number | null; say: Say }) {
  if (count === null) return null;
  return (
    <span role="img" aria-label={say("stars", { count })} className="inline-flex gap-0.5 text-highlight">
      {Array.from({ length: count }, (_, n) => (
        <Star key={n} aria-hidden className="size-3.5 fill-current" strokeWidth={2} />
      ))}
    </span>
  );
}

function ItemList({ items }: { items: TileItem[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, n) => (
        <li key={n} className="flex items-center gap-2">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.icon} alt="" width={32} height={32} loading="lazy" decoding="async" className="size-8 flex-none object-contain" />
          )}
          {item.href ? (
            <Link href={item.href} className="link min-w-0 [overflow-wrap:anywhere]">
              {item.name}
            </Link>
          ) : (
            <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
          )}
          {item.qty !== undefined && <span className="text-muted tabular-nums">×{item.qty}</span>}
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-fine font-extrabold text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, n) => (
        <li key={n}>{line}</li>
      ))}
    </ul>
  );
}

function Details({ tile, labels, say }: { tile: VignetteTile; labels: Partial<FieldLabels>; say: Say }) {
  return (
    <dl className="flex flex-col gap-4">
      {tile.size && <Fact label={labels.size ?? say("size")}>{vignetteSize(tile)}</Fact>}
      {tile.items.length > 0 && (
        <Fact label={labels.items ?? say("items")}>
          <ItemList items={tile.items} />
        </Fact>
      )}
      {tile.needs.length > 0 && (
        <Fact label={labels.other ?? say("needs")}>
          <Lines lines={tile.needs} />
        </Fact>
      )}
      {tile.rules.length > 0 && (
        <Fact label={labels.rules ?? say("rules")}>
          <Lines lines={tile.rules} />
        </Fact>
      )}
      {tile.neighbors.length > 0 && (
        <Fact label={labels.neighbor ?? say("neighbor")}>
          <ItemList items={tile.neighbors} />
        </Fact>
      )}
      {tile.attracts.length > 0 && (
        <Fact label={labels.attracts ?? say("attracts")}>
          <ItemList items={tile.attracts} />
        </Fact>
      )}
      {tile.rewards.length > 0 && (
        <Fact label={labels.reward ?? say("reward")}>
          <ItemList items={tile.rewards} />
        </Fact>
      )}
    </dl>
  );
}

function Hero({ tile }: { tile: VignetteTile }) {
  if (tile.image) return <EntryPicture src={tile.image} />;
  const icons = compositeIcons(tile);
  return (
    <span aria-hidden className="entry-card-icons" data-count={icons.length}>
      {icons.length === 0 && <Armchair className="entry-card-glyph" strokeWidth={1.75} />}
      {icons.map((icon) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={icon} src={icon} alt="" width={56} height={56} loading="lazy" decoding="async" className="entry-card-icon" />
      ))}
    </span>
  );
}

function Detail({
  tile,
  groupTitle,
  labels,
  say,
}: {
  tile: VignetteTile;
  groupTitle: string;
  labels: Partial<FieldLabels>;
  say: Say;
}) {
  const cardId = `card-${tile.id}`;
  return (
    <section
      id={tile.id}
      data-card={cardId}
      role="dialog"
      aria-labelledby={`${tile.id}-title`}
      className="vignette-detail"
    >
      <a href={`#${cardId}`} tabIndex={-1} aria-hidden className="vignette-detail-backdrop" />
      <div className="vignette-detail-sheet sheet">
        <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-2 pr-2 pl-4 sm:pl-5">
          <div className="min-w-0">
            <h3 id={`${tile.id}-title`} className="text-subhead [overflow-wrap:anywhere] hyphens-auto">
              {tile.name}
            </h3>
            <p className="flex flex-wrap items-center gap-x-2 text-fine font-bold text-muted">
              <span>{groupTitle}</span>
              {tile.number !== null && <span className="tabular-nums">{say("number", { number: tile.number })}</span>}
              <Stars count={tile.stars} say={say} />
            </p>
          </div>
          <a
            href={`#${cardId}`}
            data-close
            aria-label={say("close")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-ctl text-ink hover:bg-raise"
          >
            <X aria-hidden className="size-5" strokeWidth={2.5} />
          </a>
        </div>
        <div className="vignette-detail-body">
          {tile.image && (
            <div className="entry-card-hero mb-4 rounded-ctl">
              <EntryPicture src={tile.image} />
            </div>
          )}
          <Details tile={tile} labels={labels} say={say} />
        </div>
      </div>
    </section>
  );
}

export async function VignetteCards({
  groups,
  labels,
}: {
  groups: VignetteGroup[];
  labels: Partial<FieldLabels>;
}) {
  const say = await getTranslations("vignettes");
  return (
    <>
      {groups.map((group) => (
        <section
          key={group.id}
          id={group.id}
          aria-labelledby={`${group.id}-title`}
          className="vignette-group scroll-mt-24"
        >
          <h2 id={`${group.id}-title`} className="mb-3 text-subhead">
            {group.title}
            <span className="ms-2 text-fine font-bold text-muted tabular-nums">{group.tiles.length}</span>
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {group.tiles.map((tile) => {
              const pieces = pieceCount(tile);
              const facts = [
                tile.size ? vignetteSize(tile) : null,
                pieces > 0 ? say("pieces", { count: pieces }) : null,
                tile.neighbors[0]?.name ?? null,
              ].filter(Boolean);
              return (
                <li key={tile.id} id={`card-${tile.id}`} data-stars={tile.stars ?? undefined} className="min-w-0 scroll-mt-24">
                  <EntryCard
                    href={`#${tile.id}`}
                    plainHref
                    title={tile.name}
                    kicker={
                      <>
                        <EntryTag>{group.title}</EntryTag>
                        <Stars count={tile.stars} say={say} />
                      </>
                    }
                    meta={facts.join(" · ")}
                    hero={<Hero tile={tile} />}
                    tone="furniture"
                    phone="row"
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {groups.flatMap((group) =>
        group.tiles.map((tile) => (
          <Detail key={tile.id} tile={tile} groupTitle={group.title} labels={labels} say={say} />
        )),
      )}
    </>
  );
}
