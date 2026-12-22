"use client";

import { useLocale, useTranslations } from "next-intl";
import { actionName, isMenuAction, menuGroups, type AnimIndex } from "@/lib/character-actions";
import { cn } from "@/lib/cn";

export function ActionPicker({
  index,
  value,
  unavailable,
  onChange,
  className,
}: {
  index: AnimIndex;
  value: string | null;
  unavailable: ReadonlySet<string>;
  onChange: (id: string | null) => void;
  className?: string;
}) {
  const t = useTranslations("studio.actions");
  const locale = useLocale();
  const groups = menuGroups(index);
  const current = isMenuAction(index, value) ? (value ?? "") : "";
  const groupLabel = (group: string) => {
    const key = `groups.${group}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : group;
  };
  return (
    <span className={cn("relative inline-flex min-w-0", className)}>
      <select
        aria-label={t("label")}
        value={current}
        onChange={(event) => onChange(event.target.value || null)}
        className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-ctl border border-line-strong bg-chip pr-9 pl-4 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
      >
        {groups[0]?.group !== "idle" && <option value="">{groupLabel("idle")}</option>}
        {groups.map((group) =>
          group.group === "idle" ? (
            group.actions.map((action) => (
              <option key={action.id} value="">
                {actionName(action, locale)}
              </option>
            ))
          ) : (
            <optgroup key={group.group} label={groupLabel(group.group)}>
              {group.actions.map((action) => (
                <option key={action.id} value={action.id} disabled={unavailable.has(action.id)}>
                  {actionName(action, locale)}
                </option>
              ))}
            </optgroup>
          ),
        )}
      </select>
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3.5 size-3 -translate-y-1/2 text-ink"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </span>
  );
}
