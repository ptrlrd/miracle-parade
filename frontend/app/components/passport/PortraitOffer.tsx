"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Notice } from "@/app/components/contribute/shared";
import { Button } from "@/app/components/ui";
import { announcePhotoChange } from "@/lib/passport-photo";
import { announcePortraitUsed, forgetPortrait, usePortraitUsed, useStoredPortrait } from "./passport-neighbor-store";
import { useNeighborName } from "./use-neighbor-name";

const PassportPhotoBooth = dynamic(() => import("@/app/components/tools/PassportPhotoBooth"), { ssr: false });

export function PortraitOffer() {
  const t = useTranslations("passportMaker.claim.portrait");
  const stored = useStoredPortrait();
  const name = useNeighborName(stored?.who ?? null);
  const [open, setOpen] = useState(false);
  const done = usePortraitUsed();

  if (done !== null) {
    return (
      <Notice tone="done" className="max-w-[34rem]">
        {t("done", { name: done })}
      </Notice>
    );
  }
  if (!stored) return null;
  return (
    <section aria-label={t("title")} className="flex max-w-[34rem] flex-col gap-2 rounded-ctl bg-note p-3.5">
      <p className="text-small font-bold">{t("body", { name })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button className="min-h-11" onClick={() => setOpen(true)}>
          {t("use")}
        </Button>
        <Button variant="quiet" className="min-h-11" onClick={() => void forgetPortrait()}>
          {t("keep")}
        </Button>
      </div>
      {open && (
        <PassportPhotoBooth
          neighbor={stored}
          editLink={false}
          onClose={() => setOpen(false)}
          onSaved={() => {
            announcePhotoChange();
            forgetPortrait();
            setOpen(false);
            announcePortraitUsed(name);
          }}
        />
      )}
    </section>
  );
}
