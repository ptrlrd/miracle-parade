"use client";

import { X } from "lucide-react";
import { useShellStrings } from "@/app/components/shell/strings";

export function DialogClose({ onClose }: { onClose: () => void }) {
  const s = useShellStrings();
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={s.close}
      className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl bg-panel text-ink transition-colors duration-150 hover:bg-panel-edge"
    >
      <X aria-hidden className="size-5" strokeWidth={2.8} />
    </button>
  );
}
