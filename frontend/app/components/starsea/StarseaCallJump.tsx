import { getTranslations } from "next-intl/server";
import { JumpRow } from "@/app/components/ui/JumpRow";

export async function StarseaCallJump() {
  const t = await getTranslations("starseaCall");
  return (
    <JumpRow
      label={t("jump")}
      edge="page"
      chips={[
        { id: "pools", label: t("jumpPick") },
        { id: "tracker", label: t("jumpTracker") },
        { id: "pieces", label: t("jumpPieces") },
        { id: "odds", label: t("jumpOdds") },
      ]}
    />
  );
}
