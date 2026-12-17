"use client";

import { useTranslations } from "next-intl";
import { useCharacter } from "@/app/components/character/character-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { EMPTY_LOOK, STUDIO_PATH } from "@/lib/character";
import { cn } from "@/lib/cn";
import { withReturn } from "@/lib/studio-return";

export function EditAvatarButton({
  returnKey,
  className,
  size = "md",
}: {
  returnKey: string;
  className?: string;
  size?: "sm" | "compact" | "md";
}) {
  const t = useTranslations("avatar");
  return (
    <Link
      href={withReturn(STUDIO_PATH, returnKey)}
      className={cn(buttonClasses({ variant: "primary", size }), className)}
    >
      {t("open")}
    </Link>
  );
}

export function MyAvatar({ returnKey, className }: { returnKey: string; className?: string }) {
  const t = useTranslations("avatar");
  const saved = useCharacter();
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="section-clothing mx-auto w-full max-w-sm">
        <CharacterStage
          look={saved ?? EMPTY_LOOK}
          label={t("stageLabel")}
          autoRotate={false}
          className="infobox-pic h-[22rem] sm:h-[26rem]"
        />
      </div>
      {!saved && <p className="text-center text-small text-muted">{t("empty")}</p>}
      <EditAvatarButton returnKey={returnKey} className="self-center" />
    </div>
  );
}
