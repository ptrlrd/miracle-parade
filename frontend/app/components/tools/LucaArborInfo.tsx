"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Modal from "@/app/components/shell/Modal";

function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function LucaArborInfoButton({ children }: { children: ReactNode }) {
  const t = useTranslations("lucaArbor");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  return (
    <>
      {hydrated && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t("infoOpen")}
          onClick={() => setOpen(true)}
          className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl bg-night-3 text-night-ink hover:bg-night-line focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-night-ink"
        >
          <Info aria-hidden className="size-5" />
        </button>
      )}
      {open && (
        <Modal onClose={() => setOpen(false)} label={t("infoTitle")} initialFocus={close} className="items-center justify-center p-3">
          <div className="flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-panel border border-line-strong bg-ground p-5">
            <div className="flex items-start justify-between gap-3">
              <h2>{t("infoTitle")}</h2>
              <button
                ref={close}
                type="button"
                aria-label={t("infoClose")}
                onClick={() => setOpen(false)}
                className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl bg-raise hover:bg-peach focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            {children}
          </div>
        </Modal>
      )}
    </>
  );
}

export function LucaArborAbout({ children }: { children: ReactNode }) {
  const t = useTranslations("lucaArbor");
  const hydrated = useHydrated();
  return (
    <section
      id="luca-arbor-about"
      aria-labelledby="luca-arbor-about-title"
      hidden={hydrated}
      className="flex max-w-measure flex-col gap-2"
    >
      <h2 id="luca-arbor-about-title">{t("infoTitle")}</h2>
      {children}
    </section>
  );
}
