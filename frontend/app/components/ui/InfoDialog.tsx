"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { Info } from "lucide-react";
import Modal from "@/app/components/shell/Modal";
import { DialogClose } from "@/app/components/ui/DialogClose";

const never = () => () => {};
const useScripted = () => useSyncExternalStore(never, () => true, () => false);

export function InfoDialog({
  label,
  children,
  className,
  plainFallback = "panel",
}: {
  label: string;
  children: ReactNode;
  className?: string;
  plainFallback?: "panel" | "noscript";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const script = useScripted();
  const fallback = (
    <section hidden={plainFallback === "noscript" ? false : script} aria-labelledby={`${id}-title`} className="panel">
      <h2 id={`${id}-title`} className="mb-2 font-display text-subhead font-extrabold">
        {label}
      </h2>
      <div className="max-w-[68ch] text-small">{children}</div>
    </section>
  );
  return (
    <>
      {script && (
        <button
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={
            className ??
            "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl text-ink transition-colors duration-150 hover:bg-panel"
          }
        >
          <Info aria-hidden className="size-5" strokeWidth={2.4} />
        </button>
      )}
      {plainFallback === "noscript" ? <noscript>{fallback}</noscript> : fallback}
      {open && (
        <Modal onClose={() => setOpen(false)} label={label} className="items-end justify-center sm:items-center sm:p-6">
          <div className="on-sheet flex max-h-[90dvh] w-full flex-col bg-sheet text-ink sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop">
            <header className="flex flex-none items-center justify-between gap-3 px-3.5 pt-3.5 pb-2 sm:px-5 sm:pt-5">
              <h2 className="font-display text-headline leading-tight font-extrabold">{label}</h2>
              <DialogClose onClose={() => setOpen(false)} />
            </header>
            <div className="overflow-y-auto overscroll-contain px-3.5 pb-5 text-small sm:px-5">{children}</div>
          </div>
        </Modal>
      )}
    </>
  );
}
