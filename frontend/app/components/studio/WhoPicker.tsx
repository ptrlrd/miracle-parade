"use client";

import { useState } from "react";
import { ChevronDown, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconTile } from "@/app/components/ui";
import { neighborEntityId, type DressPerson } from "@/lib/dress-characters";
import { StudioDialog } from "./StudioDialog";
import { cardButton } from "./studio-ui";

function Portrait({ person, size }: { person: DressPerson; size: "xs" | "fill" }) {
  return (
    <IconTile
      entity={{ id: neighborEntityId(person), kind: "neighbor", icon: person.icon ?? undefined }}
      size={size}
      className={size === "fill" ? "border-paper" : undefined}
    />
  );
}

function YouPortrait({ size }: { size: "xs" | "fill" }) {
  return (
    <span
      aria-hidden
      className={
        size === "fill"
          ? "grid aspect-square w-full place-items-center rounded-ctl border-[3px] border-paper bg-raise text-ink"
          : "grid size-7 flex-none place-items-center rounded-full border-2 border-snow bg-raise text-ink"
      }
    >
      <User className={size === "fill" ? "size-1/2" : "size-4"} strokeWidth={2.25} />
    </span>
  );
}

export function WhoPicker({
  person,
  people,
  onChoose,
}: {
  person: DressPerson | null;
  people: readonly DressPerson[];
  onChoose: (slug: string | null) => void;
}) {
  const t = useTranslations("studio.dress");
  const [open, setOpen] = useState(false);
  const name = person?.name ?? t("you");
  const pick = (slug: string | null) => {
    onChoose(slug);
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${t("title")} ${name}`}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ctl border border-line-strong bg-chip px-3 text-left font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong sm:w-auto sm:min-w-64"
      >
        {person ? <Portrait person={person} size="xs" /> : <YouPortrait size="xs" />}
        <span className="flex-none text-fine font-bold text-muted">{t("rowLabel")}</span>
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <ChevronDown aria-hidden className="size-4 flex-none" strokeWidth={2.75} />
      </button>
      {open && (
        <StudioDialog title={t("title")} onClose={() => setOpen(false)} wide>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            <li className="min-w-0">
              <button type="button" aria-pressed={person === null} onClick={() => pick(null)} className={cardButton(person === null)}>
                <YouPortrait size="fill" />
                <span className="mt-1.5 line-clamp-2 px-0.5 text-fine leading-tight font-extrabold break-words">{t("you")}</span>
              </button>
            </li>
            {people.map((entry) => {
              const active = person?.slug === entry.slug;
              return (
                <li key={entry.slug} className="min-w-0">
                  <button type="button" aria-pressed={active} onClick={() => pick(entry.slug)} className={cardButton(active)}>
                    <Portrait person={entry} size="fill" />
                    <span className="mt-1.5 line-clamp-2 px-0.5 text-fine leading-tight font-extrabold break-words">{entry.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </StudioDialog>
      )}
    </>
  );
}
