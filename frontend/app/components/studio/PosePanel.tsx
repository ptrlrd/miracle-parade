"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { IDLE_GROUP, actionName, findAction, isMenuAction, menuGroups, type AnimIndex } from "@/lib/character-actions";
import { cn } from "@/lib/cn";
import { RovingTabs } from "./RovingTabs";
import { StudioPanel } from "./StudioPanel";
import { CHIP_ROW, chipTab, useGridKeys } from "./studio-ui";

const POSE_GRID = "grid grid-cols-2 gap-2 lg:grid-cols-3";

export function poseGroups(index: AnimIndex | null) {
  return index ? menuGroups(index).filter((entry) => entry.group !== IDLE_GROUP) : [];
}

export function nextPose(current: string | null, tapped: string | null): string | null {
  return tapped === current ? null : tapped;
}

function PoseButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      data-card
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-center rounded-ctl border-2 px-3 py-1.5 text-center text-small leading-tight font-extrabold transition-colors duration-150",
        active ? "border-pick bg-pick text-pick-ink" : "border-line bg-chip text-ink hover:border-line-strong",
      )}
    >
      <span className="min-w-0 break-words">{children}</span>
    </button>
  );
}

function PoseGrid({ label, children }: { label: string; children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const keys = useGridKeys(list);
  return (
    <ul ref={list} aria-label={label} {...keys} className={cn("studio-cards studio-tiles", POSE_GRID)}>
      {children}
    </ul>
  );
}

export function PosePanel({
  panelId,
  index,
  value,
  still,
  onChange,
  onClose,
}: {
  panelId: string;
  index: AnimIndex;
  value: string | null;
  still: boolean;
  onChange: (id: string | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations("studio.actions");
  const locale = useLocale();
  const uid = useId();
  const groups = poseGroups(index);
  const current = isMenuAction(index, value) ? value : null;
  const [open, setOpen] = useState<string | null>(() => findAction(index, current)?.group ?? null);
  const shown = groups.find((entry) => entry.group === open) ?? groups[0];
  const groupLabel = (group: string) => {
    const key = `groups.${group}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : group;
  };
  return (
    <StudioPanel id={panelId} title={t("label")} onClose={onClose}>
      {still && <p className="mb-2 text-small text-muted">{t("still")}</p>}
      <div className={POSE_GRID}>
        <PoseButton active={current === null} onClick={() => onChange(null)}>
          {groupLabel(IDLE_GROUP)}
        </PoseButton>
      </div>
      <RovingTabs
        items={groups.map((entry) => ({ id: entry.group, label: groupLabel(entry.group), count: entry.actions.length }))}
        value={shown.group}
        onChange={setOpen}
        label={t("groupsLabel")}
        idPrefix={`${uid}tab`}
        panelId={`${uid}poses`}
        className={cn(CHIP_ROW, "mt-2")}
        tabClassName={chipTab}
      />
      <div id={`${uid}poses`} role="tabpanel" aria-labelledby={`${uid}tab-${shown.group}`} className="mt-1 min-w-0">
        <PoseGrid key={shown.group} label={groupLabel(shown.group)}>
          {shown.actions.map((action) => (
            <li key={action.id} className="min-w-0">
              <PoseButton active={current === action.id} onClick={() => onChange(nextPose(current, action.id))}>
                {actionName(action, locale)}
              </PoseButton>
            </li>
          ))}
        </PoseGrid>
      </div>
    </StudioPanel>
  );
}
