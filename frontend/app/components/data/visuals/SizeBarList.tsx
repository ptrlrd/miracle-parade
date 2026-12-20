"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import type { SizeRow } from "@/lib/creature-sizes";
import { SizeBar } from "./SizeBar";

export interface LabelledSize {
  row: SizeRow;
  rangeLabel: string;
}

export function SizeBarList({
  rows,
  scale,
  initial,
  missingLabel,
}: {
  rows: LabelledSize[];
  scale: number;
  initial: number;
  missingLabel: string;
}) {
  const t = useTranslations("data");
  const [open, setOpen] = useState(false);
  const shown = open ? rows : rows.slice(0, initial);

  return (
    <div className="flex flex-col gap-2.5">
      <ul className="divide-y-2 divide-dashed divide-line rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
        {shown.map(({ row, rangeLabel }) => (
          <SizeBar key={row.key} row={row} scale={scale} rangeLabel={rangeLabel} missingLabel={missingLabel} />
        ))}
      </ul>
      {shown.length < rows.length && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t("showMore", { count: rows.length - shown.length })}
          </Button>
        </div>
      )}
    </div>
  );
}
