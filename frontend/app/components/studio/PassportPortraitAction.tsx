"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { BookUser } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSessionView } from "@/app/components/account/session-view";
import { keepPortrait } from "@/app/components/passport/passport-neighbor-store";
import { readMarketToken } from "@/app/components/tools/market-store";
import { buttonClasses } from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import type { Look } from "@/lib/character";
import type { DressPerson } from "@/lib/dress-characters";
import { cn } from "@/lib/cn";
import { announcePhotoChange } from "@/lib/passport-photo";
import { portraitViewOf } from "@/lib/passport-view";
import type { PhotoView } from "@/lib/photo-view";
import { StudioDialog } from "./StudioDialog";

const PassportPhotoBooth = dynamic(() => import("@/app/components/tools/PassportPhotoBooth"), { ssr: false });

const PASSPORT_PATH = "/tools/passport";
const CARD_PATH = `${PASSPORT_PATH}#passport-card`;
const MAKE_PATH = `${PASSPORT_PATH}#make-passport`;

type Step = "booth" | "kept" | "saved" | "failed";

export function PassportPortraitAction({
  person,
  look,
  pose,
  capture,
  disabled,
  emphasis = false,
  className,
}: {
  person: DressPerson | null;
  look: Look;
  pose: string | null;
  capture: () => { view: PhotoView | null; at: number | null };
  disabled: boolean;
  emphasis?: boolean;
  className?: string;
}) {
  const t = useTranslations("studio.passport");
  const session = useSessionView();
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [taken, setTaken] = useState<{ view: PhotoView; at: number | null } | null>(null);

  const start = () => {
    const shot = capture();
    const view = portraitViewOf(shot.view, person !== null);
    const at = pose !== null ? shot.at : null;
    setTaken({ view, at });
    if (session === "signedIn") {
      setStep("booth");
      return;
    }
    if (!person) return;
    if (!keepPortrait({ who: person.slug, look, pose, view, at })) {
      setStep("failed");
      return;
    }
    if (readMarketToken()) setStep("kept");
    else router.push(MAKE_PATH);
  };

  const close = () => setStep(null);

  if (!person && session !== "signedIn") return null;

  return (
    <>
      <button
        type="button"
        disabled={disabled || session === "pending"}
        title={t("button")}
        onClick={start}
        className={cn(buttonClasses({ variant: emphasis ? "primary" : "secondary" }), "min-h-11", className)}
      >
        <BookUser aria-hidden className="size-4" strokeWidth={2.5} />
        <span>{t("button")}</span>
      </button>
      {step === "booth" && (
        <PassportPhotoBooth
          neighbor={person && taken ? { who: person.slug, look, pose, view: taken.view, at: taken.at } : null}
          start={!person && taken ? { pose, view: taken.view, at: taken.at } : null}
          editLink={false}
          onClose={close}
          onSaved={() => {
            announcePhotoChange();
            setStep("saved");
          }}
        />
      )}
      {step === "saved" && (
        <StudioDialog
          title={t("saved.title")}
          onClose={close}
          footer={
            <>
              <Link href={CARD_PATH} className={cn(buttonClasses({ variant: "primary" }), "min-h-11")}>
                {t("open")}
              </Link>
              <button type="button" onClick={close} className={cn(buttonClasses({ variant: "quiet" }), "min-h-11")}>
                {t("done")}
              </button>
            </>
          }
        >
          <p role="status" className="max-w-measure text-small">
            {person ? t("saved.body", { name: person.name }) : t("savedMine")}
          </p>
        </StudioDialog>
      )}
      {step === "kept" && (
        <StudioDialog
          title={t("kept.title")}
          onClose={close}
          footer={
            <>
              <Link href={MAKE_PATH} className={cn(buttonClasses({ variant: "primary" }), "min-h-11")}>
                {t("open")}
              </Link>
              <button type="button" onClick={close} className={cn(buttonClasses({ variant: "quiet" }), "min-h-11")}>
                {t("done")}
              </button>
            </>
          }
        >
          <p role="status" className="max-w-measure text-small">
            {person ? t("kept.body", { name: person.name }) : ""}
          </p>
        </StudioDialog>
      )}
      {step === "failed" && (
        <StudioDialog
          title={t("failed.title")}
          onClose={close}
          footer={
            <button type="button" onClick={close} className={cn(buttonClasses({ variant: "quiet" }), "min-h-11")}>
              {t("done")}
            </button>
          }
        >
          <p role="alert" className="max-w-measure text-small">
            {t("failed.body")}
          </p>
        </StudioDialog>
      )}
    </>
  );
}
