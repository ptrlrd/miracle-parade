"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useAccount } from "./account-store";
import { followAccount } from "./planet-follow";
import { NO_NOTES, closeNote, shownNote, withNotice } from "./sync-notes";

const TEXTS = {
  waiting: "unsaved",
  stopped: "unsavedStopped",
  signedOut: "unsavedSignedOut",
  refused: "unsavedRefused",
  profileLost: "unsavedProfile",
} as const;

export function PlanetSync() {
  const t = useTranslations("account");
  const [notes, setNotes] = useState(NO_NOTES);
  useAccount();

  useEffect(() => followAccount((notice) => setNotes((now) => withNotice(now, notice))), []);

  const note = shownNote(notes);
  if (!note) return null;
  return (
    <div className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-ctl border-2 border-line bg-paper px-3 py-2 text-small font-bold text-ink shadow-pop lg:bottom-6">
      <p role="status" className="min-w-0 flex-1">
        {t(TEXTS[note])}
      </p>
      {note !== "waiting" && note !== "stopped" && (
        <button
          type="button"
          aria-label={t("unsavedClose")}
          onClick={() => setNotes(closeNote)}
          className="-my-1 -mr-2 inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl text-muted hover:text-ink"
        >
          <X aria-hidden className="size-4" strokeWidth={2.8} />
        </button>
      )}
    </div>
  );
}
