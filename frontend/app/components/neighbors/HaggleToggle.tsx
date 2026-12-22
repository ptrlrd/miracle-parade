"use client";

import { useState, type ReactNode } from "react";
import { Segmented } from "@/app/components/ui/Segmented";

export interface HaggleSide {
  value: string;
  label: string;
  title: string;
  table: ReactNode;
}

export function HaggleToggle({ legend, sides }: { legend: string; sides: HaggleSide[] }) {
  const [side, setSide] = useState(sides[0].value);
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        legend={legend}
        options={sides.map(({ value, label }) => ({ value, label }))}
        value={side}
        onChange={setSide}
        className="max-w-sm"
      />
      {sides.map((entry) => (
        <div key={entry.value} hidden={entry.value !== side}>
          <h3 className="mb-1.5 font-display text-[1.0625rem] font-extrabold">{entry.title}</h3>
          {entry.table}
        </div>
      ))}
    </div>
  );
}
