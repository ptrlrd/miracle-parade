import { useTranslations } from "next-intl";
import { CopyText } from "@/app/components/ui/CopyText";
import { entityNumbers } from "@/lib/entity-numbers";

export function EntityNumbers({ entity }: { entity: { id: string; catalogNo?: number } }) {
  const t = useTranslations("detail");
  const { itemId, collectionNo } = entityNumbers(entity);
  if (!itemId && !collectionNo) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 text-fine tabular-nums text-muted">
      {itemId && <span>{t("itemId", { value: itemId })}</span>}
      {itemId && collectionNo && <span aria-hidden>·</span>}
      {collectionNo && <span>{t("collectionNo", { value: collectionNo })}</span>}
      {itemId && <CopyText bare text={itemId} label={t("copyItemId", { value: itemId })} />}
    </p>
  );
}
