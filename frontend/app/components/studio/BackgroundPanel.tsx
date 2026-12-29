"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import {
  PLAIN_BACKGROUNDS,
  WARDROBE,
  groupPictures,
  pictureOf,
  thumbPicture,
  type BackgroundGroup,
  type BackgroundId,
  type PlainBackground,
  type Size,
} from "@/lib/studio-backgrounds";
import { CardGrid, WornMark } from "./PieceCards";
import { RovingTabs } from "./RovingTabs";
import { StudioPanel } from "./StudioPanel";
import { CHIP_ROW, cardButton, chipTab } from "./studio-ui";

function BackgroundCard({
  id,
  name,
  active,
  loading,
  base,
  onPick,
}: {
  id: BackgroundId;
  name: string;
  active: boolean;
  loading: boolean;
  base?: PlainBackground | typeof WARDROBE;
  onPick: (id: BackgroundId) => void;
}) {
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        data-card
        aria-pressed={active}
        aria-busy={loading || undefined}
        onClick={() => onPick(id)}
        className={cardButton(active || loading)}
      >
        {(active || loading) && <WornMark pending={loading} />}
        <span
          aria-hidden
          data-backdrop={base}
          className={cn(
            "block w-full overflow-hidden rounded-ctl",
            base ? "studio-backdrop aspect-video sm:aspect-[3/2]" : "aspect-[3/2] bg-raise",
          )}
        >
          {pictureOf(id) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbPicture(id)}
              alt=""
              width={288}
              height={192}
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
          )}
        </span>
        <span className="mt-1 line-clamp-2 px-0.5 text-fine leading-tight font-extrabold break-words">{name}</span>
      </button>
    </li>
  );
}

export function BackgroundPanel({
  panelId,
  value,
  loading,
  stage,
  onPick,
  onClose,
}: {
  panelId: string;
  value: BackgroundId;
  loading: BackgroundId | null;
  stage: Size | null;
  onPick: (id: BackgroundId) => void;
  onClose: () => void;
}) {
  const t = useTranslations("studio.background");
  const plain = useTranslations("studio.backdrops");
  const uid = useId();
  const groups = groupPictures(stage);
  const [open, setOpen] = useState<BackgroundGroup | null>(() => pictureOf(value)?.group ?? null);
  const shown = groups.find((entry) => entry.group === open) ?? groups[0];
  const card = (id: BackgroundId, name: string, base?: PlainBackground | typeof WARDROBE): ReactNode => (
    <BackgroundCard
      key={id}
      id={id}
      name={name}
      base={base}
      active={value === id}
      loading={loading === id && value !== id}
      onPick={onPick}
    />
  );
  return (
    <StudioPanel id={panelId} title={t("label")} onClose={onClose}>
      <CardGrid label={t("plain")} className="studio-tiles">
        {card(WARDROBE, t("names.wardrobe"), WARDROBE)}
        {PLAIN_BACKGROUNDS.map((id) => card(id, plain(id), id))}
      </CardGrid>
      <RovingTabs
        items={groups.map((entry) => ({ id: entry.group, label: t(`groups.${entry.group}`) }))}
        value={shown.group}
        onChange={setOpen}
        label={t("groupsLabel")}
        idPrefix={`${uid}tab`}
        panelId={`${uid}pictures`}
        className={cn(CHIP_ROW, "mt-2")}
        tabClassName={chipTab}
      />
      <div
        id={`${uid}pictures`}
        role="tabpanel"
        aria-labelledby={`${uid}tab-${shown.group}`}
        className="mt-1 min-w-0"
      >
        <CardGrid key={shown.group} label={t(`groups.${shown.group}`)} className="studio-tiles">
          {shown.pictures.map((picture) => card(picture.id, t(`names.${picture.id}`)))}
        </CardGrid>
      </div>
    </StudioPanel>
  );
}
