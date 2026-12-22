"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/app/components/ui";

export function MoreRows({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div hidden={!open}>{children}</div>
      {!open && (
        <div className="mt-2">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {label}
          </Button>
        </div>
      )}
    </>
  );
}
