"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/cn";
import { trapTab } from "@/lib/focus-trap";

interface ModalProps {
  onClose: () => void;
  label: string;
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
  scrim?: string;
  children: ReactNode;
}

export default function Modal({
  onClose,
  label,
  initialFocus,
  className,
  scrim = "bg-scrim/70",
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const released = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    initialFocus?.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      if (dialog.open) {
        released.current = true;
        dialog.close();
      }
      previous?.focus({ preventScroll: true });
    };
  }, [initialFocus]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onKeyDown={(e) => trapTab(e, ref.current)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (released.current) released.current = false;
        else onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "on-sheet fixed inset-0 z-full m-0 size-full max-h-none max-w-none p-0 text-ink open:flex",
        scrim,
        className,
      )}
    >
      {children}
    </dialog>
  );
}
