"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Plus, X } from "lucide-react";
import {
  CopyLinkButton,
  QuantityStepper,
  roundButtonClasses,
  useAddressState,
} from "@/app/components/tools/calculator-parts";
import {
  Badge,
  IconTile,
  Select,
  TextInput,
  buttonClasses,
  chipClasses,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  CRAFT_PARAM,
  CRAFT_TYPES,
  MAX_CRAFT_QTY,
  addCraft,
  addCraftSet,
  craftCatalogOf,
  decodeCrafts,
  encodeCrafts,
  materialCatalogOf,
  removeCraft,
  setCraftQty,
  summarizeCrafts,
  type CraftData,
  type CraftLine,
  type CraftMaterial,
  type CraftType,
  type Craftable,
} from "@/lib/crafting";
import { matchNames, prepareNames } from "@/lib/profit";

const PAGE = 12;
const ADD_ANCHOR = "add-crafts";
const NO_LINES: CraftLine[] = [];

function writeCrafts(params: URLSearchParams, lines: CraftLine[]): void {
  if (lines.length > 0) params.set(CRAFT_PARAM, encodeCrafts(lines));
  else params.delete(CRAFT_PARAM);
}

function craftArt(craftable: Craftable) {
  return { id: craftable.key, kind: craftable.kind, ...(craftable.icon ? { icon: craftable.icon } : {}) };
}

function materialArt(material: CraftMaterial) {
  if (!material.kind) return undefined;
  return {
    id: material.key,
    kind: material.kind,
    ...(material.icon ? { icon: material.icon } : {}),
    ...(material.category ? { category: material.category } : {}),
  };
}

export function CraftingCalculator({ data, currency }: { data: CraftData; currency: string | null }) {
  const t = useTranslations("crafting");
  const format = useSiteFormatter();
  const uid = useId();
  const catalog = useMemo(() => craftCatalogOf(data.craftables), [data.craftables]);
  const materials = useMemo(() => materialCatalogOf(data.materials), [data.materials]);
  const read = useCallback(
    (params: URLSearchParams) => {
      const lines = decodeCrafts(params.get(CRAFT_PARAM), catalog);
      return lines.length > 0 ? lines : NO_LINES;
    },
    [catalog],
  );
  const { value: lines, change, link } = useAddressState<CraftLine[]>(read, writeCrafts);

  const [query, setQuery] = useState("");
  const [type, setType] = useState<CraftType | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [setKey, setSetKey] = useState(data.sets[0]?.key ?? "");

  const coin = currency ?? t("dough");
  const money = (amount: number) => t("amount", { amount: format.number(amount), currency: coin });
  const summary = useMemo(() => summarizeCrafts(lines, catalog, materials), [lines, catalog, materials]);
  const index = useMemo(() => prepareNames(data.craftables), [data.craftables]);
  const offered = useMemo(
    () => CRAFT_TYPES.filter((key) => data.craftables.some((craftable) => craftable.type === key)),
    [data.craftables],
  );
  const matches = useMemo(
    () => matchNames(index, query, (craftable) => type === null || craftable.type === type),
    [index, query, type],
  );
  const pickedSet = data.sets.find((set) => set.key === setKey);
  const heldQty = (key: string) => lines.find((line) => line.key === key)?.qty ?? 0;
  const partsText = (craftable: Craftable) =>
    craftable.parts
      .map((part) => `${materials.get(part.key)?.name ?? ""} ×${format.number(part.qty)}`)
      .join(", ");

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <section className="panel flex flex-col gap-2" aria-labelledby={`${uid}-needs`}>
          <h2 id={`${uid}-needs`} className="font-display text-lead font-extrabold">
            {t("materials")}
          </h2>
          {summary.needs.length === 0 ? (
            <p className="text-small text-muted">{t("noMaterials")}</p>
          ) : (
            <>
              <p aria-live="polite" className="text-small text-muted">
                {t("crafted", { count: summary.crafted })}
              </p>
              <ul className="flex flex-col">
                {summary.needs.map(({ material, qty, cost }) => (
                  <li
                    key={material.key}
                    className="flex items-center gap-2.5 border-b-2 border-dashed border-line py-1.5 last:border-b-0"
                  >
                    <IconTile entity={materialArt(material)} size="sm" />
                    <span className="min-w-0 flex-1">
                      {material.href ? (
                        <Link href={material.href} className="link block leading-tight font-extrabold">
                          {material.name}
                        </Link>
                      ) : (
                        <span className="block leading-tight font-extrabold">{material.name}</span>
                      )}
                      {material.shop && cost !== undefined && (
                        <span className="block text-fine text-muted">
                          <Link href={material.shop.href} className="link">
                            {material.shop.label}
                          </Link>
                          {" · "}
                          {money(cost)}
                        </span>
                      )}
                    </span>
                    <span className="font-display text-lead font-extrabold tabular-nums">
                      ×{format.number(qty)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-t-2 border-dashed border-line pt-2 text-small">
                {summary.soldInShops > 0 ? (
                  <>
                    <p className="font-extrabold">{t("shopTotal", { price: money(summary.shopTotal) })}</p>
                    {summary.notSold > 0 && (
                      <p className="text-muted">{t("notSold", { count: summary.notSold })}</p>
                    )}
                  </>
                ) : (
                  <p className="text-muted">{t("noneSold")}</p>
                )}
              </div>
            </>
          )}
        </section>

        <section aria-labelledby={`${uid}-list`} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${uid}-list`} className="min-w-0 flex-1 font-display text-lead font-extrabold">
              {t("yourList")}
            </h2>
            {lines.length > 0 && (
              <>
                <CopyLinkButton link={link} label={t("copyLink")} copiedLabel={t("copied")} className="min-h-10" />
                <button
                  type="button"
                  onClick={() => change(() => [])}
                  className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-10")}
                >
                  {t("clear")}
                </button>
              </>
            )}
          </div>
          {lines.length === 0 ? (
            <p className="rounded-ctl border-2 border-dashed border-rule-strong px-3 py-3 text-small text-muted">
              {t("empty")}{" "}
              <a href={`#${ADD_ANCHOR}`} className="link lg:hidden">
                {t("jumpToAdd")}
              </a>
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {lines.map((line) => {
                const craftable = catalog.get(line.key);
                if (!craftable) return null;
                return (
                  <li key={line.key} className="rounded-ctl border-2 border-line bg-paper p-2.5">
                    <div className="flex items-center gap-2.5">
                      <IconTile entity={craftArt(craftable)} size="sm" />
                      <span className="min-w-0 flex-1">
                        <Link href={craftable.href} className="link block leading-tight font-extrabold">
                          {craftable.name}
                        </Link>
                        <span className="block text-fine text-muted">{partsText(craftable)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => change((current) => removeCraft(current, line.key))}
                        aria-label={t("remove", { name: craftable.name })}
                        className={roundButtonClasses()}
                      >
                        <X aria-hidden className="size-4" strokeWidth={3} />
                      </button>
                    </div>
                    <div className="mt-2">
                      <QuantityStepper
                        value={line.qty}
                        max={MAX_CRAFT_QTY}
                        onChange={(qty) => change((current) => setCraftQty(current, line.key, qty))}
                        labels={{
                          less: t("less", { name: craftable.name }),
                          more: t("more", { name: craftable.name }),
                          amount: t("quantity", { name: craftable.name }),
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section id={ADD_ANCHOR} aria-labelledby={`${uid}-add`} className="flex min-w-0 scroll-mt-20 flex-col gap-3">
        <h2 id={`${uid}-add`} className="font-display text-lead font-extrabold">
          {t("add")}
        </h2>

        {data.sets.length > 0 && (
          <div className="panel flex flex-col gap-2">
            <label htmlFor={`${uid}-set`} className="font-extrabold">
              {t("addSet")}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                id={`${uid}-set`}
                value={setKey}
                onChange={(event) => setSetKey(event.target.value)}
                className="min-w-0 flex-1 basis-44"
              >
                {data.sets.map((set) => (
                  <option key={set.key} value={set.key}>
                    {set.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                disabled={!pickedSet}
                onClick={() => pickedSet && change((current) => addCraftSet(current, pickedSet))}
                className={buttonClasses({ variant: "primary" })}
              >
                <Plus aria-hidden className="size-4" strokeWidth={3} />
                {t("addPieces", { count: pickedSet?.pieces.length ?? 0 })}
              </button>
            </div>
            {pickedSet && (
              <p className="text-fine text-muted">
                {t("setNote", { count: pickedSet.pieces.length, size: pickedSet.size })}
              </p>
            )}
          </div>
        )}

        <TextInput
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PAGE);
          }}
          placeholder={t("search")}
          aria-label={t("search")}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
        />
        {offered.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("type")}>
            <button
              type="button"
              aria-pressed={type === null}
              onClick={() => {
                setType(null);
                setShown(PAGE);
              }}
              className={chipClasses({ pressed: type === null, roomy: true })}
            >
              {t("allTypes")}
            </button>
            {offered.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={type === key}
                onClick={() => {
                  setType(key);
                  setShown(PAGE);
                }}
                className={chipClasses({ pressed: type === key, roomy: true })}
              >
                {t(`types.${key}`)}
              </button>
            ))}
          </div>
        )}
        <p role="status" className="text-fine text-muted tabular-nums">
          {t("count", { count: matches.length })}
        </p>
        {matches.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noMatch")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {matches.slice(0, shown).map((craftable) => {
              const held = heldQty(craftable.key);
              return (
                <li
                  key={craftable.key}
                  className="flex min-h-14 items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5"
                >
                  <IconTile entity={craftArt(craftable)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-extrabold">{craftable.name}</span>
                    <span className="block text-fine text-muted">{partsText(craftable)}</span>
                  </span>
                  {held > 0 && <Badge aria-label={t("inList", { count: held })}>×{held}</Badge>}
                  <button
                    type="button"
                    onClick={() => change((current) => addCraft(current, craftable.key))}
                    aria-label={t("addNamed", { name: craftable.name })}
                    className={roundButtonClasses()}
                  >
                    <Plus aria-hidden className="size-4" strokeWidth={3} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {matches.length > shown && (
          <button
            type="button"
            onClick={() => setShown((count) => count + PAGE * 2)}
            className={cn(chipClasses({ roomy: true }), "self-start")}
          >
            {t("showMore", { count: matches.length - shown })}
          </button>
        )}
        <p className="max-w-measure text-fine text-muted">{t("note")}</p>
      </section>
    </div>
  );
}
