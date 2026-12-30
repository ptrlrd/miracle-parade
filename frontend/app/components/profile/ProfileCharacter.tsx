"use client";

import { useCallback, useState, type ReactNode } from "react";
import { WAITING_STAGE } from "@/lib/dressed";
import dynamic from "next/dynamic";

const ProfileLook = dynamic(() => import("./ProfileLook"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full motion-safe:animate-pulse" />,
});

export function ProfileCharacter({
  wearing,
  body,
  name,
  plain,
  beside,
}: {
  wearing: string[];
  body: unknown;
  name: string;
  plain: ReactNode;
  beside: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const recover = useCallback(() => setFailed(false), []);
  const look = <ProfileLook wearing={wearing} body={body} name={name} onUnavailable={fail} onRecovered={recover} />;
  if (failed) {
    return (
      <div className="relative">
        {plain}
        <div aria-hidden className={WAITING_STAGE}>
          <div className="h-72 w-72">{look}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_2fr]">
        <div className="infobox-pic h-72 w-full overflow-hidden sm:h-80 md:h-[26rem]">
          {look}
        </div>
        <div className="flex min-w-0 flex-col gap-3">{beside}</div>
    </div>
  );
}
