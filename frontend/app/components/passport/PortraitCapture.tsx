"use client";

import { useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import type { Look } from "@/lib/character";
import { editorApi, type AnonymousPassportState } from "@/lib/editor-api";
import { DEFAULT_PORTRAIT_RECIPE } from "@/lib/anonymous-passport";
import type { Reason } from "@/app/components/tools/UpdateCardPhoto";

const PhotoRetake = dynamic(() => import("@/app/components/tools/UpdateCardPhoto").then((loaded) => loaded.PhotoRetake), {
  ssr: false,
});

export function PortraitCapture({
  look,
  token,
  onSaved,
  onFail,
}: {
  look: Look;
  token: string;
  onSaved: (passport: AnonymousPassportState) => void;
  onFail: (reason: Reason) => void;
}) {
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });
  const upload = useCallback(
    async (data: string) => {
      const { passport } = await editorApi.setAnonymousPassportPhoto(data, token);
      saved.current(passport);
      return passport.photo;
    },
    [token],
  );
  return <PhotoRetake recipe={DEFAULT_PORTRAIT_RECIPE} look={look} upload={upload} onDone={() => undefined} onFail={onFail} />;
}
