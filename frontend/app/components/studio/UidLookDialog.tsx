"use client";

import { useTranslations } from "next-intl";
import { UidImport } from "@/app/components/ui/UidImport";
import { usePlayer } from "@/app/components/account/player-store";
import { Button } from "@/app/components/ui";
import { importOutcome, lookFromPreview } from "@/lib/enka-import";
import { StudioDialog } from "./StudioDialog";
import { useStudio } from "./studio-context";

export default function UidLookDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("studio.uid");
  const { manifest, send, announce } = useStudio();
  const player = usePlayer();

  return (
    <StudioDialog
      title={t("title")}
      onClose={onClose}
      footer={
        <Button type="button" variant="secondary" className="min-h-11" onClick={onClose}>
          {t("close")}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-small">{t("lead")}</p>
        <UidImport
          initialUid={player.uid}
          title={null}
          onImport={(preview) => {
            const found = lookFromPreview(manifest, preview);
            if (!found) return null;
            send({ type: "load", look: found.look, source: { kind: "custom" } });
            announce(t("worn", { count: found.worn }));
            return importOutcome(preview, ["look"], {
              left: found.left,
              leftBy: { pieces: found.left },
              overlap: found.overlap,
            });
          }}
        />
        <p className="text-fine text-muted">{t("colors")}</p>
      </div>
    </StudioDialog>
  );
}
