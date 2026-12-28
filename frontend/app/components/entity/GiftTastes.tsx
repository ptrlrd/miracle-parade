import type { ReactNode } from "react";
import { Heart, HeartCrack, ThumbsUp } from "lucide-react";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { lovesAcross, type TasteItem, type TasteTag } from "@/lib/gift-tastes";
import { HoverCard } from "./HoverCard";

export interface GiftTasteLabels {
  loves: string;
  likes: string;
  dislikes: string;
  furniture: string;
  clothing: string;
}

export interface LovedGift extends TasteItem {
  note?: string;
  preview?: ReactNode;
}

export interface TasteGroup {
  items: readonly TasteItem[];
  tags: readonly TasteTag[];
}

const GROUP_ICON = { loves: Heart, likes: ThumbsUp, dislikes: HeartCrack } as const;

const COLUMNS: Readonly<Record<number, string>> = {
  1: "",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
};

function Group({
  id,
  kind,
  title,
  count,
  level,
  children,
}: {
  id: string;
  kind: keyof typeof GROUP_ICON;
  title: string;
  count: number;
  level: "h2" | "h3";
  children: ReactNode;
}) {
  const Icon = GROUP_ICON[kind];
  const Heading = level;
  return (
    <section
      aria-labelledby={id}
      className="border-t border-line pt-5 first:border-t-0 first:pt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 lg:first:border-l-0 lg:first:pl-0"
    >
      <Heading id={id} className="flex items-center gap-2 font-display text-subhead leading-tight font-extrabold">
        <Icon aria-hidden className="size-5 flex-none text-section-text" strokeWidth={2.2} />
        {title}
        <span className="font-sans text-fine font-bold text-muted tabular-nums">{count}</span>
      </Heading>
      {children}
    </section>
  );
}

function Tile({ gift }: { gift: LovedGift }) {
  const link = (
    <Link
      href={gift.href}
      aria-label={gift.name}
      title={gift.name}
      className="flex min-h-11 flex-col items-center gap-1.5 rounded-ctl px-0.5 py-1 text-center text-micro leading-tight font-extrabold text-ink hover:text-section-text"
    >
      <IconTile entity={gift.art} size="md" className="shrink-0" />
      <span aria-hidden className="min-w-0 [overflow-wrap:anywhere]">
        {gift.name}
      </span>
    </Link>
  );
  return gift.preview ? <HoverCard card={gift.preview}>{link}</HoverCard> : link;
}

function ItemRows({ items, wide = false }: { items: readonly LovedGift[]; wide?: boolean }) {
  return (
    <ul className={cn("mt-2", wide ? "grid gap-x-8 md:grid-cols-2" : "divide-y divide-line-strong/40")}>
      {items.map((gift) => {
        const link = (
          <Link
            href={gift.href}
            className="flex h-full min-h-12 items-center gap-3 py-1 text-small leading-tight font-bold text-ink hover:text-section-text"
          >
            <IconTile entity={gift.art} size="sm" className="size-10! shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="block">{gift.name}</span>
              {gift.note && <span className="mt-0.5 block text-micro font-normal text-muted">{gift.note}</span>}
            </span>
          </Link>
        );
        return (
          <li key={gift.key} className={cn("min-w-0", wide && "border-b border-line-strong/40")}>
            {gift.preview ? <HoverCard card={gift.preview}>{link}</HoverCard> : link}
          </li>
        );
      })}
    </ul>
  );
}

function TileGrid({ items }: { items: readonly LovedGift[] }) {
  const across = lovesAcross(items.map((gift) => gift.name));
  return (
    <ul className={cn("mt-3 grid gap-x-2 gap-y-3", across === 4 ? "grid-cols-4" : "grid-cols-3")}>
      {items.map((gift) => (
        <li key={gift.key} className="min-w-0">
          <Tile gift={gift} />
        </li>
      ))}
    </ul>
  );
}

function TagLine({ label, tags }: { label?: string; tags: readonly TasteTag[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="mt-4">
      {label && <p className="text-fine font-extrabold text-muted">{label}</p>}
      <ul className={cn("flex flex-wrap gap-2", label && "mt-2")}>
        {tags.map((tag) => (
          <li
            key={tag.key}
            className="inline-flex h-8 max-w-full items-center rounded-tag bg-chip px-2.5 text-micro leading-none font-bold whitespace-nowrap text-ink"
          >
            <span className="truncate">{tag.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tags({ tags, labels }: { tags: readonly TasteTag[]; labels: GiftTasteLabels }) {
  const within = (segment: "furniture" | "clothing") => tags.filter((tag) => tag.segments.includes(segment));
  const other = tags.filter((tag) => tag.segments.length === 0);
  return (
    <>
      <TagLine label={labels.furniture} tags={within("furniture")} />
      <TagLine label={labels.clothing} tags={within("clothing")} />
      <TagLine tags={other} />
    </>
  );
}

type BoxLevel = "h3" | "h4" | "h5";

function BoxGroup({
  title,
  count,
  kind,
  level: Heading,
  className,
  children,
}: {
  title: string;
  count: number;
  kind: keyof typeof GROUP_ICON;
  level: BoxLevel;
  className?: string;
  children: ReactNode;
}) {
  const Icon = GROUP_ICON[kind];
  return (
    <section className={cn("min-w-0", className)}>
      <Heading className="infobox-sub flex items-center gap-2 text-lead!">
        <Icon aria-hidden className="size-5 flex-none text-section-text" strokeWidth={2.2} />
        {title}
        <span className="font-sans text-fine font-bold text-muted tabular-nums">{count}</span>
      </Heading>
      {children}
    </section>
  );
}

export function GiftTastesBox({
  loves,
  likes,
  dislikes,
  labels,
  level = "h3",
  wide = false,
}: {
  loves: readonly LovedGift[];
  likes: TasteGroup;
  dislikes: TasteGroup;
  labels: GiftTasteLabels;
  level?: BoxLevel;
  wide?: boolean;
}) {
  const size = (group: TasteGroup) => group.items.length + group.tags.length;
  return (
    <div className={wide ? "grid gap-x-8 gap-y-6 md:grid-cols-2 [&_.infobox-sub]:mt-0" : undefined}>
      {loves.length > 0 && (
        <BoxGroup level={level} kind="loves" title={labels.loves} count={loves.length} className={wide ? "md:col-span-2" : undefined}>
          <ItemRows items={loves} wide={wide} />
        </BoxGroup>
      )}
      {size(likes) > 0 && (
        <BoxGroup level={level} kind="likes" title={labels.likes} count={size(likes)}>
          {likes.items.length > 0 && <ItemRows items={likes.items} />}
          <Tags tags={likes.tags} labels={labels} />
        </BoxGroup>
      )}
      {size(dislikes) > 0 && (
        <BoxGroup level={level} kind="dislikes" title={labels.dislikes} count={size(dislikes)}>
          {dislikes.items.length > 0 && <ItemRows items={dislikes.items} />}
          <Tags tags={dislikes.tags} labels={labels} />
        </BoxGroup>
      )}
    </div>
  );
}

export function GiftTastes({
  loves,
  likes,
  dislikes,
  labels,
  idPrefix,
  level = "h2",
  framed = true,
  className,
}: {
  loves: readonly LovedGift[];
  likes: TasteGroup;
  dislikes: TasteGroup;
  labels: GiftTasteLabels;
  idPrefix: string;
  level?: "h2" | "h3";
  framed?: boolean;
  className?: string;
}) {
  const size = (group: TasteGroup) => group.items.length + group.tags.length;
  const groups = [loves.length, size(likes), size(dislikes)].filter((count) => count > 0).length;
  if (groups === 0) return null;
  return (
    <div
      className={cn(
        "grid gap-5 lg:gap-6",
        framed && "sm:rounded-panel sm:bg-panel sm:p-5",
        COLUMNS[groups],
        className,
      )}
    >
      {loves.length > 0 && (
        <Group id={`${idPrefix}-loves`} kind="loves" title={labels.loves} count={loves.length} level={level}>
          <TileGrid items={loves} />
        </Group>
      )}
      {size(likes) > 0 && (
        <Group id={`${idPrefix}-likes`} kind="likes" title={labels.likes} count={size(likes)} level={level}>
          {likes.items.length > 0 && <TileGrid items={likes.items} />}
          <Tags tags={likes.tags} labels={labels} />
        </Group>
      )}
      {size(dislikes) > 0 && (
        <Group id={`${idPrefix}-dislikes`} kind="dislikes" title={labels.dislikes} count={size(dislikes)} level={level}>
          {dislikes.items.length > 0 && <TileGrid items={dislikes.items} />}
          <Tags tags={dislikes.tags} labels={labels} />
        </Group>
      )}
    </div>
  );
}
