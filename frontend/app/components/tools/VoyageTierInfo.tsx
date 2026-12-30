"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import Modal from "@/app/components/shell/Modal";
import { DialogClose } from "@/app/components/ui/DialogClose";

const NOTES = ["creatures", "crops", "flowers", "ore"] as const;
const SECTION_ID = "how-tiers-work";

const isAsked = () => window.location.hash === `#${SECTION_ID}`;
const ASK_EVENTS = ["hashchange", "popstate"] as const;
const onAsked = (notify: () => void) => {
  for (const event of ASK_EVENTS) window.addEventListener(event, notify);
  return () => {
    for (const event of ASK_EVENTS) window.removeEventListener(event, notify);
  };
};

const OpenTiers = createContext<(() => void) | null>(null);

const never = () => () => {};
const useScripted = () => useSyncExternalStore(never, () => true, () => false);

function TierBody() {
  const t = useTranslations("voyage.tierGuide");
  const tv = useTranslations("voyage");
  return (
    <div className="flex max-w-[68ch] flex-col gap-2 text-small">
      <p>{tv("lead")}</p>
      <p>
        {t("intro")} {t("fourth")}
      </p>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
        {NOTES.map((key) => (
          <div key={key} className="contents">
            <dt className="font-extrabold">{t(`${key}.label`).replace(/[:：]\s*$/, "")}</dt>
            <dd>{t(`${key}.text`)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-fine text-muted">{tv("note")}</p>
      <p className="text-fine text-muted">{t("note")}</p>
    </div>
  );
}

export function TierInfoProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("voyage.tierGuide");
  const [opened, setOpen] = useState(false);
  const asked = useSyncExternalStore(onAsked, isAsked, () => false);
  const script = useScripted();
  const open = opened || asked;
  const close = () => {
    setOpen(false);
    if (!isAsked()) return;
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  return (
    <OpenTiers value={script ? () => setOpen(true) : null}>
      {children}
      <section id={SECTION_ID} hidden={script} aria-labelledby={`${SECTION_ID}-title`} className="panel scroll-mt-24">
        <h2 id={`${SECTION_ID}-title`} className="mb-2 font-display text-subhead font-extrabold">
          {t("summary")}
        </h2>
        <TierBody />
      </section>
      {open && (
        <Modal
          onClose={close}
          label={t("summary")}
          className="items-end justify-center sm:items-center sm:p-6"
        >
          <div className="on-sheet flex max-h-[90dvh] w-full flex-col bg-sheet text-ink sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop">
            <header className="flex flex-none items-center justify-between gap-3 px-3.5 pt-3.5 pb-2 sm:px-5 sm:pt-5">
              <h2 className="font-display text-headline leading-tight font-extrabold">{t("summary")}</h2>
              <DialogClose onClose={close} />
            </header>
            <div className="overflow-y-auto overscroll-contain px-3.5 pb-5 sm:px-5">
              <TierBody />
            </div>
          </div>
        </Modal>
      )}
    </OpenTiers>
  );
}

export function TierInfoButton({ onMap = false }: { onMap?: boolean }) {
  const t = useTranslations("voyage.tierGuide");
  const open = useContext(OpenTiers);
  if (!open) return null;
  if (onMap) {
    return (
      <button
        type="button"
        aria-label={t("summary")}
        aria-haspopup="dialog"
        onClick={open}
        className="absolute top-3 right-3 z-edge inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl text-night-sea-ink transition-colors duration-150 hover:text-highlight focus-visible:outline-3 focus-visible:outline-offset-[-2px] focus-visible:outline-night-sea-ink"
      >
        <Info aria-hidden className="size-6 drop-shadow-[0_1px_2px_var(--night-sea)]" strokeWidth={2.4} />
      </button>
    );
  }
  return (
    <div className="pointer-events-none sticky top-[calc(var(--spacing-header)+0.5rem)] z-edge h-0">
      <button
        type="button"
        aria-label={t("summary")}
        aria-haspopup="dialog"
        onClick={open}
        className="pointer-events-auto absolute top-5 right-5 inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl bg-scrim/35 text-snow transition-colors duration-150 hover:bg-scrim/60 focus-visible:outline-snow"
      >
        <Info aria-hidden className="size-5" strokeWidth={2.4} />
      </button>
    </div>
  );
}

export function TierInfoLink({ className }: { className?: string }) {
  const t = useTranslations("voyage.tierGuide");
  const open = useContext(OpenTiers);
  return (
    <a
      href={`#${SECTION_ID}`}
      aria-haspopup={open ? "dialog" : undefined}
      onClick={(event) => {
        if (!open) return;
        event.preventDefault();
        open();
      }}
      className={className}
    >
      {t("summary")}
    </a>
  );
}
